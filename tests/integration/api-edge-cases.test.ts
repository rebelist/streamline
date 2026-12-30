import { describe, expect, it } from 'vitest';
import type { Sprint, Ticket } from '../../src/domain/entities';
import { type FetchFn, HttpClient, normalizeBaseUrl } from '../../src/infrastructure/http/http-client';
import { JiraDataCenterClient, toTicket } from '../../src/infrastructure/jira/jira-client';

const client = (fetch: FetchFn, waits: number[] = []) =>
  new HttpClient({
    serviceName: 'Jira',
    baseUrl: 'https://jira.example.com',
    headers: { Authorization: 'Bearer secret-token-123' },
    fetch,
    sleep: (ms) => {
      waits.push(ms);
      return Promise.resolve();
    },
  });
const answering = (body: string, status: number) => client(() => Promise.resolve(new Response(body, { status })));

describe('HTTP failures', () => {
  it('retries when the server cannot be reached, then says why', async () => {
    const waits: number[] = [];
    const offline = client(() => Promise.reject(new Error('getaddrinfo ENOTFOUND')), waits);

    await expect(offline.get('/x')).rejects.toThrow('Could not reach Jira at https://jira.example.com');
    expect(waits).toEqual([1000, 2000, 4000]);
  });

  it('reports a failure that is not an Error', async () => {
    const odd = client(() => {
      // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
      return Promise.reject('socket closed');
    });

    await expect(odd.get('/x')).rejects.toThrow('(socket closed)');
  });

  it('waits with its own timer when none is given', async () => {
    let calls = 0;
    const flaky = new HttpClient({
      serviceName: 'Jira',
      baseUrl: 'https://jira.example.com',
      headers: {},
      fetch: () => Promise.resolve(Response.json({}, { status: ++calls === 1 ? 503 : 200 })),
    });

    await expect(flaky.get('/x')).resolves.toMatchObject({ data: {} });
    expect(calls).toBe(2);
  });

  it.each([
    [404, 'could not find'],
    [500, 'returned an error (500)'],
  ])('explains status %i', async (status, explanation) => {
    await expect(answering('', status).get('/x')).rejects.toThrow(explanation);
  });

  it('explains a rate limit that does not end', async () => {
    await expect(answering('', 429).get('/x')).rejects.toThrow('rate limiting');
  });

  it.each([
    ['{"errorMessages":["No such field"]}', 'Jira said: No such field'],
    ['{"error":{"message":"Bad id"}}', 'Jira said: Bad id'],
    ['{"message":"Too wide"}', 'Jira said: Too wide'],
    ['token=secret-token-123 refused', 'Jira said: token=*** refused'],
  ])('passes on the reason in %s', async (body, said) => {
    await expect(answering(body, 400).get('/x')).rejects.toThrow(said);
  });

  it.each(['<html>Sign in</html>', '{"message":{"nested":true}}'])('leaves out an unreadable reason', async (body) => {
    await expect(answering(body, 400).get('/x')).rejects.not.toThrow('said');
  });

  it('refuses an answer that is not JSON', async () => {
    await expect(answering('<html></html>', 200).get('/x')).rejects.toThrow('did not answer with JSON');
  });

  it('refuses an address that is not a URL', () => {
    expect(() => normalizeBaseUrl('jira')).toThrow('full server address');
  });
});

/** A Jira that answers each request with the next of the given bodies. */
const jira = (...bodies: unknown[]) => {
  const urls: URL[] = [];
  const api = new JiraDataCenterClient(
    client((url) => {
      urls.push(new URL(url));
      return Promise.resolve(Response.json(bodies[urls.length - 1]));
    }),
  );
  return { api, urls };
};

describe('Jira answers that are incomplete', () => {
  it('reads a ticket with almost no fields', () => {
    const dates = { created: '2026-01-01T00:00:00Z', updated: '2026-01-02T00:00:00Z' };
    const ticket = toTicket({ key: 'SHOP-9', fields: { ...dates, points: 'many' } }, 'points');

    expect(ticket).toMatchObject({ summary: '', type: '', status: '', storyPoints: null, transitions: [] });
  });

  it('records when a ticket joined each sprint, once', () => {
    const move = (created: string, field: string, from: string | null, to: string | null) => ({
      created,
      items: [{ field, from, to, fromString: null, toString: null }],
    });
    const ticket = toTicket(
      {
        key: 'SHOP-9',
        fields: { created: '2026-01-01T00:00:00Z', updated: '2026-01-09T00:00:00Z' },
        changelog: {
          histories: [
            move('2026-01-05T00:00:00Z', 'Sprint', '41', '41, 42'),
            move('2026-01-02T00:00:00Z', 'Sprint', null, '41'),
            move('2026-01-06T00:00:00Z', 'Sprint', '42', '41'),
            move('2026-01-07T00:00:00Z', 'status', null, null),
          ],
        },
      },
      null,
    );

    expect(ticket.sprintAdditions.map((addition) => addition.sprintId)).toEqual([41, 42]);
    expect(ticket.transitions).toEqual([{ at: Date.parse('2026-01-07T00:00:00Z'), from: '', to: '' }]);
  });

  it('asks for the whole history when the search cuts it short', async () => {
    const dates = { created: '2026-01-01T00:00:00Z', updated: '2026-01-02T00:00:00Z' };
    const history = {
      created: dates.updated,
      items: [{ field: 'status', from: null, to: null, fromString: 'To Do', toString: 'Done' }],
    };
    const { api, urls } = jira(
      { issues: [{ key: 'SHOP-1', fields: dates, changelog: { total: 1, histories: [] } }], total: 1 },
      { changelog: { total: 1, histories: [history] } },
    );
    const tickets: Ticket[] = [];
    const query = { projectKey: 'SHOP', teamField: '', teamValue: '', issueTypes: ['Bug'] };

    await api.searchTickets({ ...query, storyPointsField: null, updatedSince: 0, now: 60_000 }, (page) => {
      tickets.push(...page);
    });

    expect(urls[1]?.pathname).toBe('/rest/api/2/issue/SHOP-1');
    expect(tickets[0]?.transitions).toHaveLength(1);
  });

  it('reads sprints until the last page', async () => {
    const page = (id: number, isLast: boolean) => ({ values: [{ id, name: `S${id}`, state: 'FUTURE' }], isLast });
    const { api } = jira(page(1, false), page(2, true));

    const sprints: Sprint[] = await api.listSprints(1);

    expect(sprints.map((sprint) => sprint.id)).toEqual([1, 2]);
    expect(sprints[0]).toMatchObject({ state: 'future', goal: '', startedAt: null });
  });

  it('stops paging when a page comes back empty', async () => {
    await expect(jira({ issues: [], total: 5 }).api.listSprintTicketKeys(1)).resolves.toEqual([]);
    await expect(jira({ values: [], isLast: false }).api.listSprints(1)).resolves.toEqual([]);
  });

  it('copes with a missing name or story points field', async () => {
    await expect(jira({ name: 'ada' }).api.testConnection()).resolves.toContain('ada');
    await expect(jira({}).api.testConnection()).resolves.toContain('unknown user');
    await expect(jira([]).api.findStoryPointsField()).resolves.toBeNull();
  });
});
