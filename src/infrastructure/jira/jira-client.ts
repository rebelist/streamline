import type { JiraClient, JiraTicketQuery, PageHandler } from '../../application/ports';
import type { Sprint, SprintAddition, StatusChange, Ticket } from '../../domain/entities';
import type { HttpClient } from '../http/http-client';

const PAGE_SIZE = 100;
const SPRINT_PAGE_SIZE = 50;
/** Keys are tiny, so more fit in one request. The server may return fewer than asked for. */
const KEY_PAGE_SIZE = 500;

interface JiraHistory {
  created: string;
  items: {
    field: string;
    from: string | null;
    to: string | null;
    fromString: string | null;
    toString: string | null;
  }[];
}

interface JiraIssue {
  key: string;
  fields: {
    summary?: string;
    issuetype?: { name: string };
    status?: { name: string };
    created: string;
    updated: string;
    [field: string]: unknown;
  };
  changelog?: { total?: number; histories: JiraHistory[] };
}

interface JiraSprint {
  id: number;
  name: string;
  state: string;
  goal?: string;
  startDate?: string;
  endDate?: string;
  completeDate?: string;
}

const timestamp = (value: string | undefined): number | null => (value ? Date.parse(value) : null);

const quote = (value: string) => `"${value.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`;

export function buildTicketJql(query: JiraTicketQuery): string {
  const clauses = [`project = ${quote(query.projectKey)}`];
  if (query.teamField && query.teamValue) {
    const field = /^cf\[\d+\]$/.test(query.teamField) ? query.teamField : quote(query.teamField);
    clauses.push(`${field} = ${quote(query.teamValue)}`);
  }
  clauses.push(`issuetype IN (${query.issueTypes.map(quote).join(', ')})`);
  // A relative date avoids depending on the time zone of the Jira user.
  const minutes = Math.max(1, Math.ceil((query.now - query.updatedSince) / 60_000));
  clauses.push(`updated >= "-${minutes}m"`);
  return `${clauses.join(' AND ')} ORDER BY key ASC`;
}

const parseSprintIds = (value: string | null): number[] =>
  (value ?? '')
    .split(',')
    .map((part) => Number(part.trim()))
    .filter((id) => Number.isInteger(id) && id > 0);

export function toTicket(issue: JiraIssue, storyPointsField: string | null): Ticket {
  const transitions: StatusChange[] = [];
  const sprintAdditions: SprintAddition[] = [];
  const histories = [...(issue.changelog?.histories ?? [])].sort(
    (a, b) => Date.parse(a.created) - Date.parse(b.created),
  );

  for (const history of histories) {
    const at = Date.parse(history.created);
    for (const item of history.items) {
      if (item.field === 'status') {
        transitions.push({ at, from: item.fromString ?? '', to: item.toString ?? '' });
      } else if (item.field === 'Sprint') {
        const before = new Set(parseSprintIds(item.from));
        for (const sprintId of parseSprintIds(item.to)) {
          if (!before.has(sprintId) && !sprintAdditions.some((addition) => addition.sprintId === sprintId)) {
            sprintAdditions.push({ sprintId, at });
          }
        }
      }
    }
  }

  const points = storyPointsField ? issue.fields[storyPointsField] : null;

  return {
    key: issue.key,
    summary: issue.fields.summary ?? '',
    type: issue.fields.issuetype?.name ?? '',
    status: issue.fields.status?.name ?? '',
    storyPoints: typeof points === 'number' ? points : null,
    createdAt: Date.parse(issue.fields.created),
    updatedAt: Date.parse(issue.fields.updated),
    transitions,
    sprintAdditions,
  };
}

/** Client for self-hosted Jira (Data Center and Server), authenticated with a personal access token. */
export class JiraDataCenterClient implements JiraClient {
  constructor(private readonly http: HttpClient) {}

  async testConnection(): Promise<string> {
    const { data } = await this.http.get<{ displayName?: string; name?: string }>('/rest/api/2/myself');
    return `Connected to Jira as ${data.displayName ?? data.name ?? 'unknown user'}.`;
  }

  async findStoryPointsField(): Promise<string | null> {
    const { data } = await this.http.get<{ id: string; name: string }[]>('/rest/api/2/field');
    const names = ['story points', 'story point estimate'];
    return data.find((field) => names.includes(field.name.toLowerCase()))?.id ?? null;
  }

  async listSprints(boardId: number): Promise<Sprint[]> {
    const sprints: Sprint[] = [];
    for (let startAt = 0; ; ) {
      const { data } = await this.http.get<{ values: JiraSprint[]; isLast?: boolean }>(
        `/rest/agile/1.0/board/${boardId}/sprint`,
        { state: 'active,closed', startAt, maxResults: SPRINT_PAGE_SIZE },
      );
      for (const sprint of data.values) {
        sprints.push({
          id: sprint.id,
          name: sprint.name,
          goal: sprint.goal ?? '',
          state: sprint.state.toLowerCase() as Sprint['state'],
          startedAt: timestamp(sprint.startDate),
          endsAt: timestamp(sprint.endDate),
          completedAt: timestamp(sprint.completeDate),
        });
      }
      startAt += data.values.length;
      if (data.isLast !== false || data.values.length === 0) {
        return sprints;
      }
    }
  }

  async listSprintTicketKeys(sprintId: number): Promise<string[]> {
    const keys: string[] = [];
    for (;;) {
      const { data } = await this.http.get<{ issues: { key: string }[]; total: number }>(
        `/rest/agile/1.0/sprint/${sprintId}/issue`,
        { fields: 'key', startAt: keys.length, maxResults: PAGE_SIZE },
      );
      keys.push(...data.issues.map((issue) => issue.key));
      if (keys.length >= data.total || data.issues.length === 0) {
        return keys;
      }
    }
  }

  async searchTickets(query: JiraTicketQuery, onPage: PageHandler<Ticket>): Promise<void> {
    const jql = buildTicketJql(query);
    const fields = ['summary', 'issuetype', 'status', 'created', 'updated'];
    if (query.storyPointsField) {
      fields.push(query.storyPointsField);
    }

    for (let startAt = 0; ; ) {
      // A GET on purpose: Jira's XSRF check can refuse a POST from a desktop app with 403, even with a valid token.
      const { data } = await this.http.get<{ issues: JiraIssue[]; total: number }>('/rest/api/2/search', {
        jql,
        startAt,
        maxResults: PAGE_SIZE,
        fields: fields.join(','),
        expand: 'changelog',
      });
      const issues = await Promise.all(data.issues.map((issue) => this.withFullHistory(issue)));
      await onPage(issues.map((issue) => toTicket(issue, query.storyPointsField)));
      startAt += data.issues.length;
      if (startAt >= data.total || data.issues.length === 0) {
        return;
      }
    }
  }

  async listTicketKeys(query: JiraTicketQuery): Promise<string[] | null> {
    const jql = buildTicketJql(query);
    const keys = new Set<string>();
    let expected: number | null = null;

    for (let startAt = 0; ; ) {
      const { data } = await this.http.get<{ issues: { key: string }[]; total: number }>('/rest/api/2/search', {
        jql,
        startAt,
        maxResults: KEY_PAGE_SIZE,
        fields: 'key',
      });
      // A ticket removed during paging shifts the others, so one could be skipped and taken for deleted.
      if (expected !== null && data.total !== expected) {
        return null;
      }
      expected = data.total;
      data.issues.forEach((issue) => keys.add(issue.key));
      startAt += data.issues.length;
      if (startAt >= data.total || data.issues.length === 0) {
        return keys.size === data.total ? [...keys] : null;
      }
    }
  }

  private async withFullHistory(issue: JiraIssue): Promise<JiraIssue> {
    const changelog = issue.changelog;
    if (!changelog?.total || changelog.total <= changelog.histories.length) {
      return issue;
    }
    const { data } = await this.http.get<JiraIssue>(`/rest/api/2/issue/${encodeURIComponent(issue.key)}`, {
      expand: 'changelog',
      fields: 'key',
    });
    return { ...issue, changelog: data.changelog };
  }
}
