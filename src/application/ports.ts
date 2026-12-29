import type { Deployment, Incident, Sprint, Ticket } from '../domain/entities';
import type { SourceName } from '../shared/metrics';

/** Stores API tokens so that only this app, for this macOS user, can read them. */
export interface SecretStore {
  isAvailable(): boolean;
  has(name: SourceName): boolean;
  get(name: SourceName): string | null;
  set(name: SourceName, value: string): void;
  delete(name: SourceName): void;
}

export type PageHandler<T> = (items: T[]) => void | Promise<void>;

export interface JiraTicketQuery {
  projectKey: string;
  teamField: string;
  teamValue: string;
  issueTypes: string[];
  storyPointsField: string | null;
  /** Only tickets updated at or after this moment. */
  updatedSince: number;
  now: number;
}

export interface JiraClient {
  testConnection(): Promise<string>;
  findStoryPointsField(): Promise<string | null>;
  listSprints(boardId: number): Promise<Sprint[]>;
  listSprintTicketKeys(sprintId: number): Promise<string[]>;
  searchTickets(query: JiraTicketQuery, onPage: PageHandler<Ticket>): Promise<void>;
  /** The keys of all matching tickets, or null if the list changed while it was being read. */
  listTicketKeys(query: JiraTicketQuery): Promise<string[] | null>;
}

export interface MergeRequestSummary {
  projectId: string;
  iid: number;
  title: string;
  author: string;
  state: string;
  draft: boolean;
  createdAt: number;
  updatedAt: number;
  mergedAt: number | null;
  url: string | null;
}

export interface ReviewTimeline {
  /** When the merge request was last marked ready before its first review. */
  readyAt: number;
  firstReviewAt: number | null;
}

export interface GitLabClient {
  testConnection(): Promise<string>;
  listDeployments(
    projectId: string,
    environment: string,
    updatedSince: number,
    onPage: PageHandler<Deployment>,
  ): Promise<void>;
  listMergeRequests(projectId: string, updatedSince: number, onPage: PageHandler<MergeRequestSummary>): Promise<void>;
  getReviewTimeline(mergeRequest: MergeRequestSummary, ignoredReviewers: string[]): Promise<ReviewTimeline>;
  /** When the oldest commit of a merge request was written, or null if it has none. */
  getFirstCommitAt(projectId: string, iid: number): Promise<number | null>;
  /** Lines added and removed by a merge request, without generated and lock files. */
  getChangedLines(projectId: string, iid: number): Promise<number>;
}

export interface PagerDutyClient {
  testConnection(): Promise<string>;
  listIncidents(serviceIds: string[], since: number, until: number, onPage: PageHandler<Incident>): Promise<void>;
}

/** Builds API clients from the current connection settings. Returns null when a source is not configured. */
export interface ClientFactory {
  jira(): JiraClient | null;
  gitlab(): GitLabClient | null;
  pagerDuty(): PagerDutyClient | null;
}
