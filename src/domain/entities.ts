/** All timestamps are epoch milliseconds. */

export interface StatusChange {
  at: number;
  from: string;
  to: string;
}

export interface SprintAddition {
  sprintId: number;
  at: number;
}

export interface Ticket {
  key: string;
  summary: string;
  type: string;
  status: string;
  storyPoints: number | null;
  createdAt: number;
  updatedAt: number;
  transitions: StatusChange[];
  /** When the ticket was moved into a sprint. Tickets created inside a sprint have no entry. */
  sprintAdditions: SprintAddition[];
}

export interface Sprint {
  id: number;
  name: string;
  goal: string;
  state: 'active' | 'closed' | 'future';
  startedAt: number | null;
  endsAt: number | null;
  completedAt: number | null;
}

export interface SprintMember {
  sprintId: number;
  ticketKey: string;
}

export interface Deployment {
  projectId: string;
  id: number;
  environment: string;
  status: string;
  ref: string;
  finishedAt: number;
  url: string | null;
}

export interface MergeRequest {
  projectId: string;
  iid: number;
  title: string;
  author: string;
  state: string;
  draft: boolean;
  createdAt: number;
  updatedAt: number;
  readyAt: number;
  firstReviewAt: number | null;
  mergedAt: number | null;
  /** When the oldest commit was written. Read once the request is merged. */
  firstCommitAt: number | null;
  /** Lines added and removed, without generated and lock files. Read once a request is merged. */
  changedLines: number | null;
  url: string | null;
}

export interface Incident {
  id: string;
  number: number;
  title: string;
  serviceId: string;
  urgency: string;
  /** The priority name, such as P1, or null when none was set. */
  priority: string | null;
  status: string;
  createdAt: number;
  resolvedAt: number | null;
  url: string | null;
}
