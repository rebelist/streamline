import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SyncService } from '../../src/application/sync-service';
import { StoredConnectionClientFactory } from '../../src/infrastructure/client-factory';
import { EncryptedSecretStore } from '../../src/infrastructure/secrets/encrypted-secret-store';
import { type Db, openDatabase } from '../../src/infrastructure/sqlite/database';
import { SqliteDeliveryRepository } from '../../src/infrastructure/sqlite/delivery-repository';
import { SqliteDataMaintenance, SqliteSettingsRepository, SqliteSyncStateRepository } from '../../src/infrastructure/sqlite/state-repositories';
import { SqliteTeamRepository } from '../../src/infrastructure/sqlite/team-repository';
import { SqliteWorkItemRepository } from '../../src/infrastructure/sqlite/work-item-repository';
import { defaultGeneralSettings } from '../../src/application/general-settings';
import { defaultTeamConfig } from '../../src/shared/team-defaults';
import { fakeEncryptor } from '../helpers/fake-encryptor';
import { type FakeServices, GOOD_TOKEN, startFakeServices } from '../helpers/fake-services';

const DAY = 86_400_000;

let services: FakeServices;
let db: Db;
let sync: SyncService;
let workItems: SqliteWorkItemRepository;
let delivery: SqliteDeliveryRepository;
let settings: SqliteSettingsRepository;
let syncState: SqliteSyncStateRepository;
let teamId: number;
let clock: number;

beforeEach(async () => {
  services = await startFakeServices();
  db = openDatabase(':memory:');
  const teams = new SqliteTeamRepository(db);
  workItems = new SqliteWorkItemRepository(db);
  delivery = new SqliteDeliveryRepository(db);
  settings = new SqliteSettingsRepository(db);
  syncState = new SqliteSyncStateRepository(db);
  const secrets = new EncryptedSecretStore(db, fakeEncryptor);
  for (const source of ['jira', 'gitlab', 'pagerduty'] as const) {
    settings.saveBaseUrl(source, services.url);
    secrets.set(source, GOOD_TOKEN);
  }

  const config = defaultTeamConfig('Rocket');
  config.jira.projectKey = 'SHOP';
  config.jira.boardId = 533;
  config.gitlab.projects = ['group/api'];
  config.pagerDuty.serviceIds = ['PSVC1'];
  teamId = teams.insert(config).id;

  clock = Date.now();
  sync = new SyncService({
    teams,
    workItems,
    delivery,
    syncState,
    settings,
    clients: new StoredConnectionClientFactory(settings, secrets, {
      fetch,
      allowInsecureLoopback: true,
      sleep: () => Promise.resolve(),
    }),
    now: () => clock,
    systemTimeZone: 'UTC',
  });
});

afterEach(async () => {
  db.close();
  await services.close();
});

const statuses = async () => (await sync.sync()).results.map((result) => [result.source, result.status]);
const searchJql = () =>
  services
    .requestsTo('/search')
    .filter((request) => request.query.get('fields') !== 'key')
    .map((request) => request.query.get('jql') ?? '');
const requestedMinutes = () => Number(/-(\d+)m/.exec(searchJql().at(-1) ?? '')?.[1]);

describe('SyncService', () => {
  it('stores everything from all three sources on the first run', async () => {
    expect(await statuses()).toEqual([
      ['jira', 'ok'],
      ['gitlab', 'ok'],
      ['pagerduty', 'ok'],
    ]);

    expect(workItems.listTickets(teamId)).toHaveLength(3);
    expect(workItems.listSprints(teamId)).toHaveLength(2);
    expect(workItems.listSprintMembers(teamId)).toHaveLength(3);
    expect(delivery.listDeployments(teamId)).toHaveLength(3);
    expect(delivery.listMergeRequests(teamId).every((mr) => mr.firstReviewAt !== null)).toBe(true);
    expect(delivery.listIncidents(teamId)).toHaveLength(1);
    expect(settings.getLastReport()?.results).toHaveLength(3);
    // Twelve months of history by default.
    expect(requestedMinutes()).toBeGreaterThan(360 * 24 * 60);
  });

  it('does not fetch stored history again', async () => {
    await sync.sync();
    services.requests.length = 0;
    clock += 60 * 60_000;

    await sync.sync();

    // Only what changed in the last hour, plus a ten minute overlap.
    expect(requestedMinutes()).toBe(70);
    // The closed sprint is final; only the active one is read again.
    expect(services.requestsTo('/sprint/41/issue')).toHaveLength(0);
    expect(services.requestsTo('/sprint/42/issue')).toHaveLength(1);
    // Reviews that already happened are not read again.
    expect(services.requestsTo('/notes')).toHaveLength(0);
    const since = services.requestsTo('/deployments')[0]?.query.get('updated_after') ?? '';
    expect(Date.parse(since)).toBe(clock - 70 * 60_000);
    expect(workItems.listTickets(teamId)).toHaveLength(3);
    expect(delivery.listDeployments(teamId)).toHaveLength(3);
  });

  it('loads older history when the history setting grows', async () => {
    await sync.sync();
    settings.saveGeneral({ ...defaultGeneralSettings('UTC'), historyMonths: 24 });

    await sync.sync();

    expect(requestedMinutes()).toBeGreaterThan(700 * 24 * 60);
  });

  it('keeps going when one source fails, and catches up next time', async () => {
    services.failNext('/deployments', 500);

    expect(await statuses()).toEqual([
      ['jira', 'ok'],
      ['gitlab', 'error'],
      ['pagerduty', 'ok'],
    ]);
    expect(syncState.find(teamId, 'gitlab:deployments:group/api')).toBeNull();

    expect((await statuses())[1]).toEqual(['gitlab', 'ok']);
    expect(delivery.listDeployments(teamId)).toHaveLength(3);
  });

  it('resumes an interrupted ticket sync without duplicates', async () => {
    let calls = 0;
    const original = workItems.upsertTickets.bind(workItems);
    workItems.upsertTickets = (id, tickets) => {
      calls += 1;
      if (calls === 2) {
        throw new Error('disk full');
      }
      original(id, tickets);
    };

    const report = await sync.sync();
    expect(report.results[0]).toMatchObject({ status: 'error', message: 'disk full' });
    expect(workItems.listTickets(teamId)).toHaveLength(2);
    expect(syncState.find(teamId, 'jira:tickets')).toBeNull();

    await sync.sync();
    expect(workItems.listTickets(teamId)).toHaveLength(3);
  });

  it('refreshes incidents that were still open', async () => {
    const incident = services.data.incidents[0] as Record<string, unknown>;
    incident['status'] = 'triggered';
    incident['resolved_at'] = null;
    await sync.sync();
    expect(delivery.listIncidents(teamId)[0]?.resolvedAt).toBeNull();

    clock += DAY;
    incident['status'] = 'resolved';
    incident['resolved_at'] = new Date(clock - 60_000).toISOString();
    await sync.sync();

    expect(delivery.listIncidents(teamId)[0]?.resolvedAt).not.toBeNull();
  });

  it('reads commit dates and sizes of merged requests once, and incident priorities', async () => {
    await sync.sync();
    const commits = () => services.requestsTo('/commits').length;

    expect(delivery.listMergeRequests(teamId).every((request) => request.firstCommitAt !== null)).toBe(true);
    // Three lines of code changed; the lock file in the same request does not count.
    expect(delivery.listMergeRequests(teamId).map((request) => request.changedLines)).toEqual([3, 3]);
    expect(delivery.listIncidents(teamId)[0]?.priority).toBe('P1');
    const first = commits();
    const sizesRead = services.requestsTo('/diffs').length;
    expect(first).toBe(2);

    clock += DAY;
    await sync.sync();
    expect(commits()).toBe(first);
    expect(services.requestsTo('/diffs')).toHaveLength(sizesRead);
  });

  it('skips sources that are not set up', async () => {
    settings.deleteBaseUrl('pagerduty');

    const report = await sync.sync();

    expect(report.results[2]).toMatchObject({ status: 'skipped', message: 'PagerDuty is not connected.' });
  });

  it('reads older deployments again after they are cleared, but not merge requests', async () => {
    await sync.sync();
    services.requests.length = 0;
    new SqliteDataMaintenance(db).clearDeployments(teamId);

    await sync.sync();

    expect(delivery.listDeployments(teamId)).toHaveLength(3);
    expect(services.requestsTo('/notes')).toHaveLength(0);
  });

  it('removes tickets that were deleted or moved in Jira', async () => {
    await sync.sync();
    services.data.issues.splice(0, 1);
    clock += 60 * 60_000;

    const report = await sync.sync();

    expect(workItems.listTickets(teamId).map((ticket) => ticket.key)).toEqual(['SHOP-2', 'SHOP-3']);
    expect(report.results[0]?.message).toContain('1 removed');
  });

  it('keeps the stored tickets if Jira suddenly lists none', async () => {
    await sync.sync();
    services.data.issues.splice(0);
    clock += 60 * 60_000;

    await sync.sync();

    expect(workItems.listTickets(teamId)).toHaveLength(3);
  });

  it('runs one sync at a time', async () => {
    const [first, second] = await Promise.all([sync.sync(), sync.sync()]);

    expect(second).toBe(first);
    expect(services.requestsTo('/search')).toHaveLength(2);
    expect(sync.isSyncing).toBe(false);
  });
});
