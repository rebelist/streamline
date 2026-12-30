import type { Deployment, Incident, MergeRequest, Sprint, Ticket } from '../../src/domain/entities';
import type { MetricContext } from '../../src/domain/metrics';
import { calendarPeriods, previousInterval, rangeToInterval } from '../../src/domain/periods';
import { analyzeTicket } from '../../src/domain/ticket-lifecycle';
import { WorkingTimeCalculator } from '../../src/domain/working-time';

export const at = (iso: string): number => Date.parse(iso);

export const workflow = { inProgressStatuses: ['In Progress', 'In Review'], doneStatuses: ['Done'] };

/** A ticket that moved through the given statuses, listed as `[timestamp, status]`. */
export function ticket(key: string, moves: [string, string][] = [], overrides: Partial<Ticket> = {}): Ticket {
  let previous = 'To Do';
  const transitions = moves.map(([timestamp, to]) => {
    const change = { at: at(timestamp), from: previous, to };
    previous = to;
    return change;
  });
  return {
    key,
    summary: `Summary of ${key}`,
    type: 'User Story',
    status: previous,
    storyPoints: 3,
    createdAt: at('2025-05-05T09:00Z'),
    updatedAt: transitions.at(-1)?.at ?? at('2025-05-05T09:00Z'),
    transitions,
    sprintAdditions: [],
    ...overrides,
  };
}

export function sprint(overrides: Partial<Sprint> = {}): Sprint {
  return {
    id: 1,
    name: 'Sprint One',
    goal: '',
    state: 'closed',
    startedAt: at('2025-05-05T09:00Z'),
    endsAt: at('2025-05-16T17:00Z'),
    completedAt: at('2025-05-16T15:00Z'),
    ...overrides,
  };
}

export function deployment(id: number, finishedAt: string, overrides: Partial<Deployment> = {}): Deployment {
  return {
    projectId: 'group/api',
    id,
    environment: 'production',
    status: 'success',
    ref: 'main',
    finishedAt: at(finishedAt),
    url: null,
    ...overrides,
  };
}

export function incident(id: string, createdAt: string, resolvedAt: string | null, urgency = 'high'): Incident {
  return {
    id,
    number: Number(id.replace(/\D/g, '')) || 1,
    title: `Incident ${id}`,
    serviceId: 'PSERVICE',
    urgency,
    priority: null,
    status: resolvedAt ? 'resolved' : 'triggered',
    createdAt: at(createdAt),
    resolvedAt: resolvedAt ? at(resolvedAt) : null,
    url: null,
  };
}

export function mergeRequest(iid: number, readyAt: string, firstReviewAt: string | null): MergeRequest {
  return {
    projectId: 'group/api',
    iid,
    title: `Merge request ${iid}`,
    author: 'ada',
    state: 'merged',
    draft: false,
    createdAt: at(readyAt),
    updatedAt: at(readyAt),
    readyAt: at(readyAt),
    firstReviewAt: firstReviewAt ? at(firstReviewAt) : null,
    mergedAt: null,
    changedLines: null,
    firstCommitAt: null,
    url: null,
  };
}

/** Monday to Friday, 09:00 to 17:00 UTC, no holidays. */
export const calculator = new WorkingTimeCalculator(
  { isWorkingDay: (day) => ![0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay()) },
  { timeZone: 'UTC', startsAt: '09:00', endsAt: '17:00', hoursPerDay: 8 },
);

export interface ContextOptions {
  from?: string;
  to?: string;
  now?: string;
  tickets?: Ticket[];
  deployments?: Deployment[];
  incidents?: Incident[];
  mergeRequests?: MergeRequest[];
  options?: Partial<MetricContext['options']>;
}

/** Two working weeks in May 2025, bucketed by week. */
export function metricContext(overrides: ContextOptions = {}): MetricContext {
  const from = overrides.from ?? '2025-05-05';
  const to = overrides.to ?? '2025-05-18';
  const interval = rangeToInterval(from, to, 'UTC');

  return {
    interval,
    previous: previousInterval(from, to, 'UTC'),
    periods: calendarPeriods(interval, 'week', 'UTC'),
    now: at(overrides.now ?? '2025-05-19T12:00Z'),
    calculator,
    tickets: (overrides.tickets ?? []).map((value) => analyzeTicket(value, workflow)),
    deployments: overrides.deployments ?? [],
    incidents: overrides.incidents ?? [],
    mergeRequests: overrides.mergeRequests ?? [],
    options: {
      bugTypes: ['Bug'],
      failureWindowHours: 24,
      incidentUrgency: 'all',
      countedIncidents: 'all',
      priorities: [],
      workflow,
      ...overrides.options,
    },
    ticketUrl: (key) => `https://jira.example.com/browse/${key}`,
  };
}
