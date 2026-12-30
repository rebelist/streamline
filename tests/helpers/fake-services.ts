import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

export const GOOD_TOKEN = 'good-token-7f3a9c';

const DAY = 86_400_000;

export interface FakeRequest {
  method: string;
  path: string;
  query: URLSearchParams;
  body: Record<string, unknown> | null;
}

export interface FakeData {
  issues: Record<string, unknown>[];
  sprints: Record<string, unknown>[];
  sprintKeys: Record<number, string[]>;
  deployments: Record<string, unknown>[];
  mergeRequests: Record<string, unknown>[];
  notes: Record<number, Record<string, unknown>[]>;
  incidents: Record<string, unknown>[];
}

/** A small team's worth of data, dated relative to `now`. */
export function sampleData(now: number): FakeData {
  const iso = (daysAgo: number, hour = 10) => {
    const date = new Date(now - daysAgo * DAY);
    date.setUTCHours(hour, 0, 0, 0);
    return date.toISOString();
  };
  const status = (created: string, from: string, to: string) => ({
    created,
    items: [{ field: 'status', from: null, to: null, fromString: from, toString: to }],
  });
  const issue = (key: string, type: string, createdDaysAgo: number, histories: unknown[], current: string) => ({
    key,
    fields: {
      summary: `Fake ticket ${key}`,
      issuetype: { name: type },
      status: { name: current },
      created: iso(createdDaysAgo),
      updated: iso(1),
      customfield_10002: 5,
    },
    changelog: { total: histories.length, histories },
  });

  return {
    issues: [
      issue(
        'SHOP-1',
        'User Story',
        20,
        [status(iso(12), 'To Do', 'In Progress'), status(iso(9), 'In Progress', 'Done')],
        'Done',
      ),
      issue(
        'SHOP-2',
        'Task',
        25,
        [status(iso(14), 'To Do', 'In Progress'), status(iso(6), 'In Progress', 'Done')],
        'Done',
      ),
      issue('SHOP-3', 'Bug', 8, [status(iso(5), 'To Do', 'In Progress')], 'In Progress'),
    ],
    sprints: [
      {
        id: 41,
        name: 'Sprint Lantern',
        state: 'closed',
        goal: 'Ship the fake checkout',
        startDate: iso(18, 9),
        endDate: iso(4, 17),
        completeDate: iso(4, 17),
      },
      { id: 42, name: 'Sprint Meteor', state: 'active', startDate: iso(4, 18), endDate: iso(-10, 17) },
    ],
    sprintKeys: { 41: ['SHOP-1', 'SHOP-2'], 42: ['SHOP-3'] },
    deployments: [12, 9, 6].map((daysAgo, index) => ({
      id: 100 + index,
      status: 'success',
      ref: 'main',
      created_at: iso(daysAgo, 11),
      updated_at: iso(daysAgo, 11),
      environment: { name: 'production' },
      deployable: { finished_at: iso(daysAgo, 11), web_url: `https://gitlab.example.com/jobs/${index}` },
    })),
    mergeRequests: [1, 2].map((iid) => ({
      iid,
      title: `Fake merge request ${iid}`,
      author: { username: 'ada' },
      state: 'merged',
      draft: false,
      created_at: iso(10 - iid, 9),
      updated_at: iso(10 - iid, 15),
      merged_at: iso(10 - iid, 15),
      web_url: `https://gitlab.example.com/mr/${iid}`,
    })),
    notes: {
      1: [{ body: 'Looks good', system: false, created_at: iso(9, 12), author: { username: 'grace' } }],
      2: [
        { body: 'approved this merge request', system: true, created_at: iso(8, 11), author: { username: 'grace' } },
      ],
    },
    incidents: [
      {
        id: 'PINC1',
        incident_number: 1,
        title: 'Checkout is down',
        service: { id: 'PSVC1' },
        urgency: 'high',
        priority: { summary: 'P1' },
        status: 'resolved',
        created_at: iso(9, 13),
        resolved_at: iso(9, 15),
        html_url: 'https://fake.pagerduty.com/incidents/PINC1',
      },
    ],
  };
}

export interface FakeServices {
  url: string;
  data: FakeData;
  requests: FakeRequest[];
  /** Makes the next `times` requests to matching paths fail. */
  failNext(pathPart: string, status: number, times?: number, headers?: Record<string, string>): void;
  requestsTo(pathPart: string): FakeRequest[];
  close(): Promise<void>;
}

function authorized(request: IncomingMessage, path: string): boolean {
  if (path.startsWith('/rest/')) {
    return request.headers.authorization === `Bearer ${GOOD_TOKEN}`;
  }
  if (path.startsWith('/api/v4/')) {
    return request.headers['private-token'] === GOOD_TOKEN;
  }
  return request.headers.authorization === `Token token=${GOOD_TOKEN}`;
}

export async function startFakeServices(data = sampleData(Date.now()), pageSize = 2): Promise<FakeServices> {
  const requests: FakeRequest[] = [];
  const failures: { pathPart: string; status: number; times: number; headers: Record<string, string> }[] = [];

  const send = (response: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) => {
    response.writeHead(status, { 'Content-Type': 'application/json', ...headers });
    response.end(JSON.stringify(body));
  };

  const updatedAfter = (items: Record<string, unknown>[], since: string | null) =>
    since ? items.filter((item) => Date.parse(item['updated_at'] as string) >= Date.parse(since)) : items;

  const gitLabPage = (response: ServerResponse, items: unknown[], query: URLSearchParams) => {
    const page = Number(query.get('page') ?? 1);
    const next = page * pageSize < items.length ? String(page + 1) : '';
    send(response, 200, items.slice((page - 1) * pageSize, page * pageSize), { 'x-next-page': next });
  };

  const route = (response: ServerResponse, { path, query }: FakeRequest) => {
    if (path === '/rest/api/2/myself') {
      return send(response, 200, { displayName: 'Fake User' });
    }
    if (path === '/rest/api/2/field') {
      return send(response, 200, [{ id: 'customfield_10002', name: 'Story Points' }]);
    }
    if (path === '/rest/api/2/search') {
      const minutes = Number(/updated >= "-(\d+)m"/.exec(query.get('jql') ?? '')?.[1] ?? Infinity);
      const matching = data.issues.filter(
        (issue) => Date.parse((issue['fields'] as { updated: string }).updated) >= Date.now() - minutes * 60_000,
      );
      const startAt = Number(query.get('startAt') ?? 0);
      return send(response, 200, { issues: matching.slice(startAt, startAt + pageSize), total: matching.length });
    }
    if (/^\/rest\/agile\/1\.0\/board\/\d+\/sprint$/.test(path)) {
      const startAt = Number(query.get('startAt') ?? 0);
      const values = data.sprints.slice(startAt, startAt + pageSize);
      return send(response, 200, { values, isLast: startAt + values.length >= data.sprints.length });
    }
    const sprint = /^\/rest\/agile\/1\.0\/sprint\/(\d+)\/issue$/.exec(path);
    if (sprint) {
      const keys = data.sprintKeys[Number(sprint[1])] ?? [];
      const startAt = Number(query.get('startAt') ?? 0);
      return send(response, 200, {
        issues: keys.slice(startAt, startAt + pageSize).map((key) => ({ key })),
        total: keys.length,
      });
    }
    if (path === '/api/v4/user') {
      return send(response, 200, { username: 'fake-user' });
    }
    const commits = /^\/api\/v4\/projects\/[^/]+\/merge_requests\/(\d+)\/commits$/.exec(path);
    if (commits) {
      const request = data.mergeRequests.find((item) => item['iid'] === Number(commits[1]));
      const created = Date.parse(request?.['created_at'] as string);
      return gitLabPage(response, [{ authored_date: new Date(created - 3_600_000).toISOString() }], query);
    }
    const diffs = /^\/api\/v4\/projects\/[^/]+\/merge_requests\/(\d+)\/diffs$/.exec(path);
    if (diffs) {
      // Three changed lines of real code, plus a lock file that must not count.
      return gitLabPage(
        response,
        [
          { new_path: 'src/checkout.ts', diff: '@@ -1 +1,2 @@\n-old\n+new\n+more\n same' },
          { new_path: 'package-lock.json', diff: '@@ -1 +1 @@\n-1\n+2' },
        ],
        query,
      );
    }
    const notes = /^\/api\/v4\/projects\/[^/]+\/merge_requests\/(\d+)\/notes$/.exec(path);
    if (notes) {
      return gitLabPage(response, data.notes[Number(notes[1])] ?? [], query);
    }
    if (/^\/api\/v4\/projects\/[^/]+\/deployments$/.test(path)) {
      return gitLabPage(response, updatedAfter(data.deployments, query.get('updated_after')), query);
    }
    if (/^\/api\/v4\/projects\/[^/]+\/merge_requests$/.test(path)) {
      return gitLabPage(response, updatedAfter(data.mergeRequests, query.get('updated_after')), query);
    }
    if (path === '/abilities') {
      return send(response, 200, { abilities: [] });
    }
    if (path === '/incidents') {
      const since = Date.parse(query.get('since') ?? '');
      const until = Date.parse(query.get('until') ?? '');
      const matching = data.incidents.filter((incident) => {
        const created = Date.parse(incident['created_at'] as string);
        return created >= since && created < until;
      });
      const offset = Number(query.get('offset') ?? 0);
      return send(response, 200, {
        incidents: matching.slice(offset, offset + pageSize),
        more: offset + pageSize < matching.length,
      });
    }
    return send(response, 404, { message: 'Not found' });
  };

  const server = createServer((request, response) => {
    let raw = '';
    request.on('data', (chunk: Buffer) => (raw += chunk.toString()));
    request.on('end', () => {
      const url = new URL(request.url ?? '/', 'http://localhost');
      const received: FakeRequest = {
        method: request.method ?? 'GET',
        path: url.pathname,
        query: url.searchParams,
        body: raw ? (JSON.parse(raw) as Record<string, unknown>) : null,
      };
      requests.push(received);

      const failure = failures.find((entry) => entry.times > 0 && url.pathname.includes(entry.pathPart));
      if (failure) {
        failure.times -= 1;
        return send(response, failure.status, {}, failure.headers);
      }
      if (!authorized(request, url.pathname)) {
        return send(response, 401, { message: 'Unauthorized' });
      }
      return route(response, received);
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    data,
    requests,
    failNext: (pathPart, status, times = 1, headers = {}) => failures.push({ pathPart, status, times, headers }),
    requestsTo: (pathPart) => requests.filter((request) => request.path.includes(pathPart)),
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}
