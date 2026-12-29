import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AppController } from '../../src/main/app-controller';
import { handleRequest, registerIpc } from '../../src/main/ipc';
import { METRIC_IDS } from '../../src/shared/metrics';
import type { MetricsQuery } from '../../src/shared/schemas';
import { defaultTeamConfig } from '../../src/shared/team-defaults';
import { at } from '../fixtures/builders';
import { fakeEncryptor } from '../helpers/fake-encryptor';
import { type FakeServices, GOOD_TOKEN, startFakeServices } from '../helpers/fake-services';

const NOW = at('2026-12-28T12:00Z');

let directory: string;
let controller: AppController;
let services: FakeServices;
let opened: string[];

beforeEach(async () => {
  services = await startFakeServices();
  directory = mkdtempSync(join(tmpdir(), 'streamline-app-'));
  opened = [];
  controller = new AppController({
    dataDirectory: directory,
    version: '2.0.0',
    encryptor: fakeEncryptor,
    http: { fetch, allowInsecureLoopback: true, sleep: () => Promise.resolve() },
    now: () => NOW,
    systemTimeZone: 'Europe/Berlin',
    openExternal: (url) => {
      opened.push(url);
      return Promise.resolve();
    },
    onSyncProgress: () => {},
  });
});

afterEach(async () => {
  controller.close();
  rmSync(directory, { recursive: true, force: true });
  await services.close();
});

const query = (teamId: number, overrides: Partial<MetricsQuery> = {}): MetricsQuery => ({
  teamId,
  from: '2026-09-29',
  to: '2026-12-28',
  granularity: 'auto',
  metrics: [...METRIC_IDS],
  ...overrides,
});

describe('demo mode', () => {
  it('offers two teams with a value for every metric', async () => {
    await controller.setDemoMode(true);

    const state = await controller.getState();
    expect(state.teams.map((team) => team.name)).toEqual(['Rocket', 'Atlas']);

    for (const granularity of ['auto', 'week', 'month', 'sprint'] as const) {
      const results = await controller.queryMetrics(query(state.teams[0]!.id, { granularity }));
      for (const result of results) {
        expect(result, `${result.id} by ${granularity}`).toMatchObject({ status: 'ok' });
        expect(result.status === 'ok' && result.headline, `${result.id} by ${granularity}`).not.toBeNull();
      }
    }
  });

  it('lists the tickets whose history is worth a look', async () => {
    await controller.setDemoMode(true);
    const teamId = (await controller.getState()).teams[0]!.id;

    const checks = await controller.checkTickets({ teamId, from: '2026-01-01', to: '2026-12-28' });

    expect(new Set(checks.map((check) => check.kind))).toEqual(new Set(['instant', 'codeFirst', 'sentBack', 'reopened']));
  });

  it('lists sprints by name, newest first, with their tickets', async () => {
    await controller.setDemoMode(true);
    const teamId = (await controller.getState()).teams[0]!.id;

    const sprints = await controller.listSprints(teamId);
    const detail = await controller.getSprint(teamId, sprints[1]!.id);

    expect(sprints).toHaveLength(30);
    expect(sprints[0]).toMatchObject({ state: 'active' });
    expect(detail.name).toMatch(/^Sprint /);
    expect(detail.tickets.length).toBe(detail.committed.count + detail.added.count);
    expect(detail.velocity).toBeGreaterThan(0);
  });

  it('never touches real data, and cannot connect or sync', async () => {
    await controller.saveTeam({ config: defaultTeamConfig('Real team') });
    await controller.setDemoMode(true);

    await expect(controller.sync()).rejects.toThrow('demo mode');
    await controller.setDemoMode(false);

    expect((await controller.getState()).teams.map((team) => team.name)).toEqual(['Real team']);
  });
});

describe('connections', () => {
  const connect = (token: string | undefined = GOOD_TOKEN, baseUrl = services.url) =>
    controller.saveConnection({ source: 'jira', baseUrl, token });

  it('stores a token without ever returning it', async () => {
    await connect();

    const everything = JSON.stringify([await controller.getState(), await controller.getSettings()]);

    expect(everything).toContain('"hasToken":true');
    expect(everything).not.toContain(GOOD_TOKEN);
  });

  it('will not send a stored token to a different server', async () => {
    await connect();
    const elsewhere = await startFakeServices();

    await expect(connect('', elsewhere.url)).rejects.toThrow('enter the API token again');
    const test = await controller.testConnection({ source: 'jira', baseUrl: elsewhere.url });

    expect(test.ok).toBe(false);
    expect(elsewhere.requests).toHaveLength(0);
    await elsewhere.close();
  });

  it('tests a connection with the stored token', async () => {
    await connect();

    await expect(controller.testConnection({ source: 'jira', baseUrl: services.url })).resolves.toMatchObject({
      ok: true,
    });
  });
});

describe('a first sync', () => {
  const setUp = async () => {
    for (const source of ['jira', 'gitlab', 'pagerduty'] as const) {
      await controller.saveConnection({ source, baseUrl: services.url, token: GOOD_TOKEN });
    }
    const config = defaultTeamConfig('Rocket');
    config.jira.projectKey = 'SHOP';
    config.jira.boardId = 533;
    config.gitlab.projects = ['group/api'];
    config.pagerDuty.serviceIds = ['PSVC1'];
    return controller.saveTeam({ config });
  };

  it('explains what is missing until data has arrived', async () => {
    const team = await controller.saveTeam({ config: defaultTeamConfig('Rocket') });

    const [result] = await controller.queryMetrics(query(team.id, { metrics: ['cycleTime'] }));

    expect(result).toEqual({ id: 'cycleTime', status: 'unavailable', message: 'Connect Jira in Settings.' });
  });

  it('forgets synced data when the scope of a team changes, but not for display options', async () => {
    const team = await setUp();
    await controller.sync();
    const { id, ...config } = team;

    await controller.saveTeam({ id, config: { ...config, jira: { ...config.jira, sprintCloseTime: '14:00' } } });
    let [result] = await controller.queryMetrics(query(id, { metrics: ['cycleTime'] }));
    expect(result?.status).toBe('ok');

    await controller.saveTeam({ id, config: { ...config, jira: { ...config.jira, projectKey: 'OTHER' } } });
    [result] = await controller.queryMetrics(query(id, { metrics: ['cycleTime'] }));
    expect(result).toMatchObject({ status: 'unavailable', message: 'Run a sync to load data from Jira.' });
  });

  it('keeps merge requests when the environment or the project list grows', async () => {
    const team = await setUp();
    await controller.sync();
    const { id, ...config } = team;
    services.requests.length = 0;

    const projects = [...config.gitlab.projects, 'group/web'];
    await controller.saveTeam({ id, config: { ...config, gitlab: { ...config.gitlab, projects, environment: 'prod' } } });
    await controller.sync();

    // Only the added project needs its reviews read; the stored ones are not fetched again.
    const reviewed = services.requestsTo('/notes').map((request) => request.path);
    expect(reviewed.every((path) => path.includes('group%2Fweb'))).toBe(true);
  });

  it('compares with the period before only when it was synced completely', async () => {
    const team = await setUp();
    await controller.sync();
    const previous = async (from: string) => {
      const [result] = await controller.queryMetrics(query(team.id, { from, metrics: ['throughput'] }));
      return result?.status === 'ok' ? result.previous : undefined;
    };

    // Twelve months of history are stored, so the year before the last one is missing.
    await expect(previous('2026-10-01')).resolves.not.toBeNull();
    await expect(previous('2026-01-01')).resolves.toBeNull();
  });

  it('clears old data when a different server is connected after removing one', async () => {
    const team = await setUp();
    await controller.sync();
    expect((await controller.listSprints(team.id)).length).toBeGreaterThan(0);
    const elsewhere = await startFakeServices();

    await controller.removeConnection('jira');
    await controller.saveConnection({ source: 'jira', baseUrl: elsewhere.url, token: GOOD_TOKEN });

    expect(await controller.listSprints(team.id)).toEqual([]);
    await elsewhere.close();
  });

  it('syncs on a schedule only when one is chosen', async () => {
    await setUp();

    await expect(controller.syncIfDue()).resolves.toBe(false);
    expect(services.requestsTo('/search')).toHaveLength(0);

    const { general } = await controller.getSettings();
    await controller.saveGeneralSettings({ ...general, syncIntervalHours: 4 });
    await expect(controller.syncIfDue()).resolves.toBe(true);
    await expect(controller.syncIfDue()).resolves.toBe(false);
  });

  it('can reset synced data and keep the setup', async () => {
    const team = await setUp();
    await controller.sync();

    await controller.resetData(false);

    expect((await controller.getState()).teams).toHaveLength(1);
    expect(await controller.listSprints(team.id)).toEqual([]);
  });
});

describe('request validation', () => {
  it('rejects malformed arguments', async () => {
    await expect(handleRequest(controller, 'deleteTeam', ['1'])).resolves.toMatchObject({ ok: false });
    await expect(handleRequest(controller, 'openExternal', ['file:///etc/passwd'])).resolves.toMatchObject({
      ok: false,
    });
    await expect(handleRequest(controller, 'openExternal', ['https://example.com/x'])).resolves.toMatchObject({
      ok: true,
    });
    expect(opened).toEqual(['https://example.com/x']);
  });

  it('rejects dates that are still being typed and ranges too long to draw', async () => {
    for (const [from, to] of [['0002-01-01', '2026-12-28'], ['2000-01-01', '2026-12-28']]) {
      const request = { teamId: 1, from, to, granularity: 'day', metrics: ['wip'] };
      await expect(handleRequest(controller, 'queryMetrics', [request])).resolves.toMatchObject({ ok: false });
    }
  });

  it('accepts a request whose optional argument is missing', async () => {
    await expect(handleRequest(controller, 'sync', [])).resolves.toMatchObject({ ok: true });
  });

  it('refuses requests from anywhere but the app window', async () => {
    const listeners = new Map<string, (event: { senderFrame: { url: string } | null }) => unknown>();
    registerIpc(
      { handle: (channel, listener) => listeners.set(channel, listener) },
      controller,
      (url) => url === 'app://trusted',
    );
    const getState = listeners.get('streamline:getState')!;

    expect(await getState({ senderFrame: { url: 'https://evil.example' } })).toEqual({
      ok: false,
      error: 'Request refused.',
    });
    expect(await getState({ senderFrame: { url: 'app://trusted' } })).toMatchObject({ ok: true });
  });
});
