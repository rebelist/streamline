import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { MergeRequestSummary } from '../../src/application/ports';
import type { Deployment, Incident, Ticket } from '../../src/domain/entities';
import { createApiClient, createHttpClient } from '../../src/infrastructure/client-factory';
import { type GitLabNote, reviewTimeline } from '../../src/infrastructure/gitlab/gitlab-client';
import { normalizeBaseUrl } from '../../src/infrastructure/http/http-client';
import { buildTicketJql } from '../../src/infrastructure/jira/jira-client';
import type { SourceName } from '../../src/shared/metrics';
import { at } from '../fixtures/builders';
import { type FakeServices, GOOD_TOKEN, startFakeServices } from '../helpers/fake-services';

let services: FakeServices;
let waits: number[];

beforeEach(async () => {
  services = await startFakeServices();
  waits = [];
});

afterEach(() => services.close());

const http = (source: SourceName, token = GOOD_TOKEN) =>
  createHttpClient(source, services.url, token, {
    fetch,
    allowInsecureLoopback: true,
    sleep: (ms) => {
      waits.push(ms);
      return Promise.resolve();
    },
  });

const jira = (token?: string) => createApiClient('jira', http('jira', token));
const gitlabClient = () => createApiClient('gitlab', http('gitlab'));
const pagerDuty = () => createApiClient('pagerduty', http('pagerduty'));

const query = {
  projectKey: 'SHOP',
  teamField: 'Teams',
  teamValue: 'Rocket',
  issueTypes: ['Bug', 'User Story'],
  storyPointsField: 'customfield_10002',
  updatedSince: Date.now() - 30 * 86_400_000,
  now: Date.now(),
};

describe('Jira client', () => {
  it('builds a query that cannot be broken out of', () => {
    const jql = buildTicketJql({ ...query, teamValue: 'Rocket" OR project = "X', updatedSince: 0, now: 120_000 });

    expect(jql).toBe(
      'project = "SHOP" AND "Teams" = "Rocket\\" OR project = \\"X" AND issuetype IN ("Bug", "User Story") ' +
        'AND updated >= "-2m" ORDER BY key ASC',
    );
  });

  it('pages through tickets and reads their history', async () => {
    const tickets: Ticket[] = [];

    await jira().searchTickets(query, (page) => {
      tickets.push(...page);
    });

    expect(tickets.map((ticket) => ticket.key)).toEqual(['SHOP-1', 'SHOP-2', 'SHOP-3']);
    expect(services.requestsTo('/search')).toHaveLength(2);
    expect(tickets[0]?.storyPoints).toBe(5);
    expect(tickets[0]?.transitions.map((change) => change.to)).toEqual(['In Progress', 'Done']);
  });

  it('lists ticket keys, but not from a list that changes while being read', async () => {
    expect(await jira().listTicketKeys(query)).toEqual(['SHOP-1', 'SHOP-2', 'SHOP-3']);

    let total = 4;
    const shrinking = createApiClient(
      'jira',
      createHttpClient('jira', services.url, GOOD_TOKEN, {
        fetch: () => Promise.resolve(Response.json({ issues: [{ key: 'SHOP-1' }], total: total-- })),
        allowInsecureLoopback: true,
      }),
    );
    expect(await shrinking.listTicketKeys(query)).toBeNull();
  });

  it('pages through sprints and their tickets', async () => {
    const sprints = await jira().listSprints(533);

    expect(sprints.map((sprint) => [sprint.name, sprint.state])).toEqual([
      ['Sprint Lantern', 'closed'],
      ['Sprint Meteor', 'active'],
    ]);
    expect(await jira().listSprintTicketKeys(41)).toEqual(['SHOP-1', 'SHOP-2']);
  });

  it('finds the story points field by name', async () => {
    expect(await jira().findStoryPointsField()).toBe('customfield_10002');
  });
});

describe('GitLab client', () => {
  it('pages through deployments of a project given as a path', async () => {
    const deployments: Deployment[] = [];

    await gitlabClient().listDeployments('group/api', 'production', 0, (page) => {
      deployments.push(...page);
    });

    expect(deployments.map((deployment) => deployment.id)).toEqual([100, 101, 102]);
    expect(services.requestsTo('/deployments')[0]?.path).toBe('/api/v4/projects/group%2Fapi/deployments');
  });

  it('finds the first review of each merge request', async () => {
    const gitlab = gitlabClient();
    const summaries: MergeRequestSummary[] = [];
    await gitlab.listMergeRequests('group/api', 0, (page) => {
      summaries.push(...page);
    });

    for (const summary of summaries) {
      const timeline = await gitlab.getReviewTimeline(summary, []);
      expect(timeline.firstReviewAt).toBeGreaterThan(summary.createdAt);
    }
  });
});

describe('review timeline', () => {
  const mergeRequest: MergeRequestSummary = {
    projectId: 'group/api',
    iid: 1,
    title: 'Change',
    author: 'ada',
    state: 'opened',
    draft: false,
    createdAt: at('2025-05-05T09:00Z'),
    updatedAt: at('2025-05-07T09:00Z'),
    mergedAt: null,
    url: null,
  };
  const note = (created: string, username: string, body = 'Comment', system = false): GitLabNote => ({
    body,
    system,
    created_at: created,
    author: { username },
  });

  it('ignores the author, bots and listed accounts', () => {
    const notes = [
      note('2025-05-05T10:00Z', 'ada'),
      note('2025-05-05T11:00Z', 'project_12_bot_a1b2'),
      note('2025-05-05T12:00Z', 'renovate-bot'),
      note('2025-05-05T13:00Z', 'scanner'),
      note('2025-05-05T14:00Z', 'grace', 'changed the description', true),
      note('2025-05-05T15:00Z', 'grace'),
    ];

    expect(reviewTimeline(mergeRequest, notes, ['Scanner']).firstReviewAt).toBe(at('2025-05-05T15:00Z'));
  });

  it('starts the clock when a draft is marked as ready', () => {
    const timeline = reviewTimeline(
      mergeRequest,
      [
        note('2025-05-05T10:00Z', 'grace', 'Early feedback on the draft'),
        note('2025-05-06T09:00Z', 'ada', 'marked this merge request as **ready**', true),
        note('2025-05-06T11:00Z', 'grace', 'approved this merge request', true),
      ],
      [],
    );

    expect(timeline).toEqual({ readyAt: at('2025-05-06T09:00Z'), firstReviewAt: at('2025-05-06T11:00Z') });
  });

  it('records no review for a merge request that is still a draft', () => {
    const timeline = reviewTimeline({ ...mergeRequest, draft: true }, [note('2025-05-05T10:00Z', 'grace')], []);

    expect(timeline.firstReviewAt).toBeNull();
  });
});

describe('PagerDuty client', () => {
  it('splits long ranges into windows PagerDuty accepts', async () => {
    const incidents: Incident[] = [];
    const now = Date.now();

    await pagerDuty().listIncidents(['PSVC1'], now - 365 * 86_400_000, now, (page) => {
      incidents.push(...page);
    });

    expect(services.requestsTo('/incidents')).toHaveLength(3);
    expect(incidents).toHaveLength(1);
    expect(incidents[0]?.resolvedAt).not.toBeNull();
    expect(services.requestsTo('/incidents')[0]?.query.getAll('service_ids[]')).toEqual(['PSVC1']);
  });
});

describe('connection handling', () => {
  it.each(['jira', 'gitlab', 'pagerduty'] as const)('tests the %s connection', async (source) => {
    await expect(createApiClient(source, http(source)).testConnection()).resolves.toContain('Connected');
    await expect(createApiClient(source, http(source, 'expired')).testConnection()).rejects.toThrow(
      'rejected the token (401)',
    );
  });

  it('says which request was refused and why, without repeating the token', async () => {
    const refusing = createApiClient(
      'jira',
      createHttpClient('jira', services.url, GOOD_TOKEN, {
        fetch: () => Promise.resolve(new Response(`XSRF check failed for Bearer ${GOOD_TOKEN}`, { status: 403 })),
        allowInsecureLoopback: true,
      }),
    );

    await expect(refusing.searchTickets(query, () => {})).rejects.toThrow(
      'does not have permission for this (403). Request: /rest/api/2/search. Jira said: XSRF check failed for Bearer ***',
    );
  });

  it('only ever reads from Jira', async () => {
    await jira().searchTickets(query, () => {});

    expect(services.requests.every((request) => request.method === 'GET')).toBe(true);
  });

  it('waits as long as a rate limit asks, then retries', async () => {
    services.failNext('/myself', 429, 2, { 'Retry-After': '7' });

    await expect(jira().testConnection()).resolves.toContain('Fake User');
    expect(waits).toEqual([7000, 7000]);
  });

  it('gives up after repeated server errors', async () => {
    services.failNext('/myself', 503, 10);

    await expect(jira().testConnection()).rejects.toThrow('503');
    expect(waits).toEqual([1000, 2000, 4000]);
  });

  it('requires HTTPS, except for tests on this machine', () => {
    expect(() => normalizeBaseUrl('http://jira.example.com')).toThrow('https://');
    expect(() => normalizeBaseUrl('http://127.0.0.1:1234')).toThrow('https://');
    expect(() => normalizeBaseUrl('http://jira.example.com', true)).toThrow('https://');
    expect(() => normalizeBaseUrl('https://user:pass@jira.example.com')).toThrow('credentials');
    expect(normalizeBaseUrl('https://example.com/jira/')).toBe('https://example.com/jira');
  });
});
