import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EncryptedSecretStore } from '../../src/infrastructure/secrets/encrypted-secret-store';
import { type Db, openDatabase } from '../../src/infrastructure/sqlite/database';
import { SqliteDeliveryRepository } from '../../src/infrastructure/sqlite/delivery-repository';
import { MIGRATIONS } from '../../src/infrastructure/sqlite/migrations';
import {
  SqliteDataMaintenance,
  SqliteSettingsRepository,
  SqliteSyncStateRepository,
} from '../../src/infrastructure/sqlite/state-repositories';
import { SqliteTeamRepository } from '../../src/infrastructure/sqlite/team-repository';
import { SqliteWorkItemRepository } from '../../src/infrastructure/sqlite/work-item-repository';
import { defaultTeamConfig } from '../../src/shared/team-defaults';
import { deployment, incident, mergeRequest, sprint, ticket } from '../fixtures/builders';
import { fakeEncryptor } from '../helpers/fake-encryptor';

let directory: string;
let path: string;
let db: Db;

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'streamline-'));
  path = join(directory, 'test.sqlite');
  db = openDatabase(path);
});

afterEach(() => {
  db.close();
  rmSync(directory, { recursive: true, force: true });
});

const seed = () => {
  const team = new SqliteTeamRepository(db).insert(defaultTeamConfig('Rocket'));
  const work = new SqliteWorkItemRepository(db);
  const delivery = new SqliteDeliveryRepository(db);
  const moved = ticket('A-1', [['2025-05-06T10:00Z', 'In Progress']], {
    sprintAdditions: [{ sprintId: 1, at: 123 }],
  });

  work.upsertTickets(team.id, [moved]);
  work.upsertSprints(team.id, [sprint()]);
  work.replaceSprintMembers(team.id, 1, ['A-1']);
  delivery.upsertDeployments(team.id, [deployment(1, '2025-05-06T10:00Z')]);
  delivery.upsertMergeRequests(team.id, [mergeRequest(7, '2025-05-06T10:00Z', null)]);
  delivery.upsertIncidents(team.id, [incident('1', '2025-05-06T10:00Z', null)]);
  new SqliteSyncStateRepository(db).save(team.id, 'jira:tickets', { syncedUntil: 5, historyFrom: 1 });
  new SqliteSyncStateRepository(db).save(team.id, 'gitlab:deployments:group/api', { syncedUntil: 6, historyFrom: 1 });

  return { team, work, delivery, moved };
};

describe('SQLite storage', () => {
  it('creates the schema once and reopens it with the data intact', () => {
    const { team } = seed();
    db.close();

    db = openDatabase(path);

    expect(new SqliteTeamRepository(db).list()).toEqual([team]);
    expect(db.pragma('user_version', { simple: true })).toBe(MIGRATIONS.length);
  });

  it('upgrades the first version, keeping the data and reading incidents again on the next sync', () => {
    db.close();
    const old = join(directory, 'old.sqlite');
    const first = new Database(old);
    first.exec(MIGRATIONS[0] as string);
    first.pragma('user_version = 1');
    first.exec(`
      INSERT INTO teams (id, config) VALUES (1, '{"name":"Rocket"}');
      INSERT INTO incidents (team_id, id, number, title, service_id, urgency, status, created_at)
        VALUES (1, 'P1', 1, 'Down', 'PSVC', 'high', 'resolved', 50);
      INSERT INTO sync_state (team_id, resource, synced_until, history_from)
        VALUES (1, 'pagerduty:incidents', 900, 10), (1, 'jira:tickets', 900, 10);
    `);
    first.close();

    db = openDatabase(old);
    const state = new SqliteSyncStateRepository(db);

    expect(new SqliteDeliveryRepository(db).listIncidents(1)).toMatchObject([{ id: 'P1', priority: null }]);
    expect(state.find(1, 'pagerduty:incidents')).toEqual({ syncedUntil: 10, historyFrom: 10 });
    expect(state.find(1, 'jira:tickets')).toEqual({ syncedUntil: 900, historyFrom: 10 });
  });

  it('upgrades a database that had the AI metrics, keeping the dashboard layout', () => {
    db.close();
    const old = join(directory, 'v2.sqlite');
    const before = new Database(old);
    before.exec(MIGRATIONS[0] as string);
    before.exec(MIGRATIONS[1] as string);
    before.pragma('user_version = 2');
    const dashboard = {
      range: { preset: '90d' },
      granularity: 'auto',
      widgets: [
        { metric: 'aiWorkRate', x: 0, y: 0, w: 6, h: 8 },
        { metric: 'aiCycleTime', x: 6, y: 0, w: 6, h: 8 },
      ],
    };
    before.prepare('INSERT INTO teams (id, config) VALUES (1, ?)').run('{"name":"Rocket","jira":{"aiLabel":"ai"}}');
    before.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run('dashboard:1', JSON.stringify(dashboard));
    before.exec(`INSERT INTO tickets (team_id, key, summary, type, status, labels, created_at, updated_at, transitions,
      sprint_additions) VALUES (1, 'A-1', 'Kept', 'Task', 'Done', '[]', 1, 2, '[]', '[]')`);
    before.close();

    db = openDatabase(old);

    expect(new SqliteSettingsRepository(db).getDashboard(1)?.widgets).toEqual([
      { metric: 'mergeRequestSize', x: 0, y: 0, w: 6, h: 8 },
      { metric: 'reworkRate', x: 6, y: 0, w: 6, h: 8 },
      { metric: 'reviewTurnaround', x: 0, y: 1000, w: 4, h: 8 },
    ]);
    expect(new SqliteWorkItemRepository(db).listTickets(1)).toMatchObject([{ key: 'A-1', summary: 'Kept' }]);
    expect(db.prepare('SELECT config FROM teams').pluck().get()).toBe('{"name":"Rocket","jira":{}}');
  });

  it('refuses a database from a newer version', () => {
    db.pragma('user_version = 99');
    db.close();

    expect(() => openDatabase(path)).toThrow('newer version');
    db = openDatabase(join(directory, 'other.sqlite'));
  });

  it('round-trips every kind of record', () => {
    const { team, work, delivery, moved } = seed();

    expect(work.listTickets(team.id)).toEqual([moved]);
    expect(work.listSprints(team.id)).toEqual([sprint()]);
    expect(work.listSprintMembers(team.id)).toEqual([{ sprintId: 1, ticketKey: 'A-1' }]);
    expect(delivery.listDeployments(team.id)).toEqual([deployment(1, '2025-05-06T10:00Z')]);
    expect(delivery.findMergeRequest(team.id, 'group/api', 7)).toEqual(
      mergeRequest(7, '2025-05-06T10:00Z', null),
    );
    expect(delivery.listIncidents(team.id)).toEqual([incident('1', '2025-05-06T10:00Z', null)]);
  });

  it('updates records instead of duplicating them', () => {
    const { team, work, moved } = seed();

    work.upsertTickets(team.id, [{ ...moved, summary: 'Renamed' }]);

    expect(work.listTickets(team.id).map((value) => value.summary)).toEqual(['Renamed']);
  });

  it('keeps the finalized flag when a sprint is saved again', () => {
    const { team, work } = seed();
    work.markSprintFinalized(team.id, 1);

    work.upsertSprints(team.id, [sprint({ name: 'Renamed' })]);

    expect(work.finalizedSprintIds(team.id)).toEqual(new Set([1]));
    expect(work.listSprintMembers(team.id)).toHaveLength(1);
  });

  it('removes everything belonging to a deleted team', () => {
    const { team, work, delivery } = seed();

    new SqliteTeamRepository(db).delete(team.id);

    expect(work.listTickets(team.id)).toEqual([]);
    expect(work.listSprintMembers(team.id)).toEqual([]);
    expect(delivery.listDeployments(team.id)).toEqual([]);
  });

  it('clears one source and its sync position without touching the others', () => {
    const { team, work, delivery } = seed();

    new SqliteDataMaintenance(db).clearSource('jira', team.id);

    expect(work.listTickets(team.id)).toEqual([]);
    expect(work.listSprints(team.id)).toEqual([]);
    expect(delivery.listDeployments(team.id)).toHaveLength(1);
    const state = new SqliteSyncStateRepository(db);
    expect(state.find(team.id, 'jira:tickets')).toBeNull();
    expect(state.find(team.id, 'gitlab:deployments:group/api')).not.toBeNull();
  });

  it('can erase everything', () => {
    seed();
    const secrets = new EncryptedSecretStore(db, fakeEncryptor);
    secrets.set('jira', 'token');
    new SqliteSettingsRepository(db).saveBaseUrl('jira', 'https://jira.example.com');

    new SqliteDataMaintenance(db).clearAll();

    expect(new SqliteTeamRepository(db).list()).toEqual([]);
    expect(secrets.has('jira')).toBe(false);
    expect(new SqliteSettingsRepository(db).getBaseUrl('jira')).toBeNull();
  });
});

describe('EncryptedSecretStore', () => {
  it('never writes the token in plain text', () => {
    const store = new EncryptedSecretStore(db, fakeEncryptor);

    store.set('gitlab', 'glpat-very-secret-token');
    db.pragma('wal_checkpoint(TRUNCATE)');

    expect(store.get('gitlab')).toBe('glpat-very-secret-token');
    expect(readFileSync(path).includes('glpat-very-secret-token')).toBe(false);
  });

  it('refuses to save when encryption is unavailable', () => {
    const store = new EncryptedSecretStore(db, { ...fakeEncryptor, isEncryptionAvailable: () => false });

    expect(() => store.set('jira', 'token')).toThrow('not saved');
    expect(store.has('jira')).toBe(false);
  });

  it('explains how to recover when the key has changed', () => {
    new EncryptedSecretStore(db, fakeEncryptor).set('jira', 'token');
    const broken = new EncryptedSecretStore(db, {
      ...fakeEncryptor,
      decryptString: () => {
        throw new Error('bad key');
      },
    });

    expect(() => broken.get('jira')).toThrow('Enter it again');
  });
});
