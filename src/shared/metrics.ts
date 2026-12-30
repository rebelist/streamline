export const METRIC_IDS = [
  'leadTime',
  'cycleTime',
  'throughput',
  'wip',
  'workItemAge',
  'timeInStatus',
  'changeLeadTime',
  'deploymentFrequency',
  'changeFailureRate',
  'recoveryTime',
  'escapedDefects',
  'reworkRate',
  'reviewTurnaround',
  'mergeRequestSize',
] as const;

export type MetricId = (typeof METRIC_IDS)[number];
export type MetricCategory = 'Flow' | 'Engineering';
export type Unit = 'workDays' | 'workHours' | 'hours' | 'count' | 'percent' | 'perWeek' | 'lines';
export type Direction = 'lower' | 'higher' | 'neutral';
export type SourceName = 'jira' | 'gitlab' | 'pagerduty';

export interface MetricDefinition {
  id: MetricId;
  title: string;
  category: MetricCategory;
  /** One plain sentence saying what the number is. */
  summary: string;
  /** What the values on the chart are measured in. */
  axis: string;
  /** How it is calculated. */
  description: string;
  /** Which direction counts as an improvement. */
  better: Direction;
  sources: SourceName[];
}

export const METRICS: Record<MetricId, MetricDefinition> = {
  leadTime: {
    id: 'leadTime',
    title: 'Lead Time',
    category: 'Flow',
    summary: 'How long a ticket takes from being created to being done.',
    axis: 'Working days',
    description: 'Working days from ticket creation to done, for tickets completed in the period.',
    better: 'lower',
    sources: ['jira'],
  },
  cycleTime: {
    id: 'cycleTime',
    title: 'Cycle Time',
    category: 'Flow',
    summary: 'How long a ticket takes once someone starts working on it.',
    axis: 'Working days',
    description: 'Working days from the first move into progress until done, for tickets completed in the period.',
    better: 'lower',
    sources: ['jira'],
  },
  throughput: {
    id: 'throughput',
    title: 'Throughput',
    category: 'Flow',
    summary: 'How many tickets the team finishes.',
    axis: 'Tickets finished',
    description: 'Number of tickets completed in the period.',
    better: 'higher',
    sources: ['jira'],
  },
  wip: {
    id: 'wip',
    title: 'Work in Progress',
    category: 'Flow',
    summary: 'How many tickets the team works on at the same time.',
    axis: 'Tickets in progress',
    description: 'Average number of tickets in progress at the end of each day, rebuilt from status history.',
    better: 'lower',
    sources: ['jira'],
  },
  workItemAge: {
    id: 'workItemAge',
    title: 'Work Item Age',
    category: 'Flow',
    summary: 'How long each unfinished ticket has been in progress so far.',
    axis: 'Working days',
    description: 'Working days since work started, for tickets in progress right now. The date range does not apply.',
    better: 'lower',
    sources: ['jira'],
  },
  timeInStatus: {
    id: 'timeInStatus',
    title: 'Time in Status',
    category: 'Flow',
    summary: 'Where a ticket spends its time between starting and being done.',
    axis: 'Working days per ticket',
    description:
      'Average working days per completed ticket in each status, from the first time work started until done.',
    better: 'lower',
    sources: ['jira'],
  },
  changeLeadTime: {
    id: 'changeLeadTime',
    title: 'Change Lead Time',
    category: 'Engineering',
    summary: 'How long a code change takes to reach production after it is written.',
    axis: 'Working days',
    description:
      'Working days from the first commit of a merge request to the first production deployment after it was merged.',
    better: 'lower',
    sources: ['gitlab'],
  },
  deploymentFrequency: {
    id: 'deploymentFrequency',
    title: 'Deployment Frequency',
    category: 'Engineering',
    summary: 'How often the team releases to production.',
    axis: 'Deployments',
    description: 'Successful deployments to the production environment, per week on average.',
    better: 'higher',
    sources: ['gitlab'],
  },
  changeFailureRate: {
    id: 'changeFailureRate',
    title: 'Change Failure Rate',
    category: 'Engineering',
    summary: 'How many releases are followed by a production incident.',
    axis: '% of deployments',
    description:
      'Share of production deployments followed by an incident. An incident counts against the latest deployment ' +
      'inside the failure window. This is a time-based approximation.',
    better: 'lower',
    sources: ['gitlab', 'pagerduty'],
  },
  recoveryTime: {
    id: 'recoveryTime',
    title: 'Recovery Time (MTTR)',
    category: 'Engineering',
    summary: 'How long an incident stays open before it is resolved.',
    axis: 'Hours',
    description: 'Clock hours from an incident being triggered to being resolved.',
    better: 'lower',
    sources: ['pagerduty'],
  },
  escapedDefects: {
    id: 'escapedDefects',
    title: 'Escaped Defects',
    category: 'Engineering',
    summary: 'How many new bug tickets are raised.',
    axis: 'Bugs',
    description: 'Bug tickets created in the period. Includes bugs caught before release, so read it as an upper bound.',
    better: 'lower',
    sources: ['jira'],
  },
  reworkRate: {
    id: 'reworkRate',
    title: 'Rework Rate',
    category: 'Engineering',
    summary: 'How much of the finished work was fixing or redoing something.',
    axis: '% of finished tickets',
    description: 'Share of completed tickets that are bugs, or were reopened after they were done.',
    better: 'lower',
    sources: ['jira'],
  },
  reviewTurnaround: {
    id: 'reviewTurnaround',
    title: 'Code Review Turnaround',
    category: 'Engineering',
    summary: 'How long a merge request waits for its first review.',
    axis: 'Working hours',
    description:
      'Working hours from a merge request being ready until the first comment or approval by someone other than ' +
      'its author. Bots are ignored.',
    better: 'lower',
    sources: ['gitlab'],
  },
  mergeRequestSize: {
    id: 'mergeRequestSize',
    title: 'Merge Request Size',
    category: 'Engineering',
    summary: 'How many lines a typical code change adds or removes.',
    axis: 'Lines changed',
    description: 'Lines added and removed per merged merge request, leaving out generated files and lock files.',
    better: 'lower',
    sources: ['gitlab'],
  },
};

export const SOURCE_NAMES: Record<SourceName, string> = { jira: 'Jira', gitlab: 'GitLab', pagerduty: 'PagerDuty' };

/**
 * Whether choosing a ticket type narrows the metric. Releases, merge requests and incidents have no ticket type, and
 * Escaped Defects counts bugs by definition.
 */
export const followsTicketType = (id: MetricId): boolean =>
  id !== 'escapedDefects' && METRICS[id].sources.every((source) => source === 'jira');
