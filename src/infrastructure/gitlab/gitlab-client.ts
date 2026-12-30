import type { GitLabClient, MergeRequestSummary, PageHandler, ReviewTimeline } from '../../application/ports';
import type { Deployment } from '../../domain/entities';
import type { HttpClient, QueryParams } from '../http/http-client';

const PAGE_SIZE = 100;
const FINAL_DEPLOYMENT_STATUSES = new Set(['success', 'failed']);
/** Files written by tools rather than people. Nobody reviews them line by line. */
const TOOL_WRITTEN = /(^|\/)(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|composer\.lock|Gemfile\.lock|Cargo\.lock|poetry\.lock|uv\.lock|Pipfile\.lock|go\.sum)$|\.min\.(js|css)$|\.snap$/;

interface GitLabDeployment {
  id: number;
  status: string;
  ref: string;
  created_at: string;
  updated_at?: string;
  environment?: { name: string };
  deployable?: { finished_at?: string | null; web_url?: string | null } | null;
}

interface GitLabMergeRequest {
  iid: number;
  title: string;
  author: { username: string };
  state: string;
  draft?: boolean;
  created_at: string;
  updated_at: string;
  merged_at: string | null;
  web_url: string | null;
}

export interface GitLabNote {
  body: string;
  system: boolean;
  created_at: string;
  author: { username: string; bot?: boolean };
}

const BOT_USERNAME = /(^(project|group)_\d+_bot)|([_-]bot$)|(^bot[_-])|(\[bot\]$)|(^(ghost|gitlabduo)$)/i;
const READY_NOTE = /^(marked this merge request as \**ready\**|unmarked as a \**work in progress)/i;
const DRAFT_NOTE = /^marked (this merge request )?as (a )?\**(draft|work in progress)/i;

/**
 * Finds when a merge request became ready for review and when someone else first commented on it
 * or approved it. Comments made while it was still a draft do not count.
 */
export function reviewTimeline(
  mergeRequest: MergeRequestSummary,
  notes: GitLabNote[],
  ignoredReviewers: string[],
): ReviewTimeline {
  const ignored = new Set(ignoredReviewers.map((name) => name.toLowerCase()));
  const sorted = [...notes].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
  const firstToggle = sorted.find(
    (note) => note.system && (READY_NOTE.test(note.body) || DRAFT_NOTE.test(note.body)),
  );
  let isDraft = firstToggle ? READY_NOTE.test(firstToggle.body) : mergeRequest.draft;
  let readyAt = mergeRequest.createdAt;

  for (const note of sorted) {
    const at = Date.parse(note.created_at);
    if (note.system && READY_NOTE.test(note.body)) {
      isDraft = false;
      readyAt = at;
      continue;
    }
    if (note.system && DRAFT_NOTE.test(note.body)) {
      isDraft = true;
      continue;
    }

    const { username, bot } = note.author;
    const isReview = !note.system || /^approved this merge request/i.test(note.body);
    const isHumanPeer =
      username !== mergeRequest.author && !bot && !BOT_USERNAME.test(username) && !ignored.has(username.toLowerCase());
    if (!isDraft && isReview && isHumanPeer) {
      return { readyAt, firstReviewAt: at };
    }
  }

  return { readyAt, firstReviewAt: null };
}

const projectPath = (projectId: string) => `/api/v4/projects/${encodeURIComponent(projectId)}`;

export class GitLabApiClient implements GitLabClient {
  constructor(private readonly http: HttpClient) {}

  async testConnection(): Promise<string> {
    const { data } = await this.http.get<{ username: string }>('/api/v4/user');
    return `Connected to GitLab as ${data.username}.`;
  }

  async listDeployments(
    projectId: string,
    environment: string,
    updatedSince: number,
    onPage: PageHandler<Deployment>,
  ): Promise<void> {
    const query = {
      environment,
      updated_after: new Date(updatedSince).toISOString(),
      // GitLab requires this order when filtering on the update time.
      order_by: 'updated_at',
      sort: 'asc',
    };
    await this.paginate<GitLabDeployment>(`${projectPath(projectId)}/deployments`, query, async (items) => {
      await onPage(
        items
          .filter((item) => FINAL_DEPLOYMENT_STATUSES.has(item.status))
          .map((item) => ({
            projectId,
            id: item.id,
            environment: item.environment?.name ?? environment,
            status: item.status,
            ref: item.ref,
            finishedAt: Date.parse(item.deployable?.finished_at ?? item.updated_at ?? item.created_at),
            url: item.deployable?.web_url ?? null,
          })),
      );
    });
  }

  async listMergeRequests(
    projectId: string,
    updatedSince: number,
    onPage: PageHandler<MergeRequestSummary>,
  ): Promise<void> {
    const query = {
      state: 'all',
      scope: 'all',
      updated_after: new Date(updatedSince).toISOString(),
      // Creation order does not shift while paging.
      order_by: 'created_at',
      sort: 'asc',
    };
    await this.paginate<GitLabMergeRequest>(`${projectPath(projectId)}/merge_requests`, query, async (items) => {
      await onPage(
        items.map((item) => ({
          projectId,
          iid: item.iid,
          title: item.title,
          author: item.author.username,
          state: item.state,
          draft: item.draft ?? false,
          createdAt: Date.parse(item.created_at),
          updatedAt: Date.parse(item.updated_at),
          mergedAt: item.merged_at ? Date.parse(item.merged_at) : null,
          url: item.web_url,
        })),
      );
    });
  }

  async getReviewTimeline(mergeRequest: MergeRequestSummary, ignoredReviewers: string[]): Promise<ReviewTimeline> {
    const notes: GitLabNote[] = [];
    await this.paginate<GitLabNote>(
      `${projectPath(mergeRequest.projectId)}/merge_requests/${mergeRequest.iid}/notes`,
      { sort: 'asc', order_by: 'created_at' },
      (items) => {
        notes.push(...items);
      },
    );
    return reviewTimeline(mergeRequest, notes, ignoredReviewers);
  }

  async getFirstCommitAt(projectId: string, iid: number): Promise<number | null> {
    let first: number | null = null;
    await this.paginate<{ authored_date: string }>(
      `${projectPath(projectId)}/merge_requests/${iid}/commits`,
      {},
      (commits) => {
        for (const commit of commits) {
          const at = Date.parse(commit.authored_date);
          first = first === null ? at : Math.min(first, at);
        }
      },
    );
    return first;
  }

  async getChangedLines(projectId: string, iid: number): Promise<number> {
    let lines = 0;
    await this.paginate<{ new_path: string; diff: string; generated_file?: boolean }>(
      `${projectPath(projectId)}/merge_requests/${iid}/diffs`,
      {},
      (files) => {
        for (const file of files) {
          if (file.generated_file || TOOL_WRITTEN.test(file.new_path)) {
            continue;
          }
          // Very large files come without their text, so a huge change counts as at least what is shown.
          lines += file.diff.split('\n').filter((line) => line.startsWith('+') || line.startsWith('-')).length;
        }
      },
    );
    return lines;
  }

  private async paginate<T>(path: string, query: QueryParams, onPage: PageHandler<T>): Promise<void> {
    for (let page: string | null = '1'; page; ) {
      const { data, headers }: { data: T[]; headers: Headers } = await this.http.get<T[]>(path, {
        ...query,
        page,
        per_page: PAGE_SIZE,
      });
      await onPage(data);
      page = headers.get('x-next-page');
    }
  }
}
