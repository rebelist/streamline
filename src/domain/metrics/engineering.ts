import type { MetricData } from '../../shared/types';
import type { Deployment, Incident, MergeRequest } from '../entities';
import { mean, median, percentage, percentile, sum } from '../statistics';
import type { Interval } from '../ticket-lifecycle';
import { drillRecords, inPeriod, type MetricContext, type Point, within } from './context';
import { completedTickets, type CompletedTicket } from './flow';

const HOUR_MS = 3_600_000;
const WEEK_MS = 7 * 24 * HOUR_MS;

function successfulDeployments(context: MetricContext): Point<Deployment>[] {
  return context.deployments
    .filter((deployment) => deployment.status === 'success')
    .map((deployment) => ({ item: deployment, at: deployment.finishedAt }))
    .sort((a, b) => a.at - b.at);
}

/** The incidents the team counts as real, leaving out alerts by urgency and priority. */
function relevantIncidents(context: MetricContext): Incident[] {
  const { incidentUrgency, countedIncidents, priorities } = context.options;
  const wanted = new Set(priorities.map((priority) => priority.toLowerCase()));
  const hasPriority = ({ priority }: Incident) =>
    priority !== null && (wanted.size === 0 || wanted.has(priority.toLowerCase()));
  return context.incidents
    .filter((incident) => incidentUrgency === 'all' || incident.urgency === 'high')
    .filter((incident) => countedIncidents === 'all' || hasPriority(incident));
}

/** How long changes took from their first commit to the production deployment that carried them. */
export function changeLeadTime(context: MetricContext): MetricData {
  const deployments = new Map<string, Point<Deployment>[]>();
  for (const point of successfulDeployments(context)) {
    deployments.set(point.item.projectId, [...(deployments.get(point.item.projectId) ?? []), point]);
  }
  const points: Point<{ request: MergeRequest; days: number }>[] = context.mergeRequests.flatMap((request) => {
    const { mergedAt, firstCommitAt } = request;
    const released = deployments.get(request.projectId) ?? [];
    // Something merged before the first stored deployment may have shipped long before it.
    if (mergedAt === null || firstCommitAt === null || released.length === 0 || mergedAt < (released[0]?.at ?? 0)) {
      return [];
    }
    const deployment = released.find((point) => point.at >= mergedAt);
    if (!deployment) {
      return [];
    }
    const days = context.calculator.workingDaysBetween(Math.min(firstCommitAt, deployment.at), deployment.at);
    return [{ item: { request, days }, at: deployment.at }];
  });
  const days = (selected: typeof points) => selected.map((point) => point.item.days);
  const current = days(within(points, context.interval));

  return {
    unit: 'workDays',
    headline: median(current),
    previous: median(days(within(points, context.previous))),
    secondary: [
      { label: '85th percentile', value: percentile(current, 85), unit: 'workDays' },
      { label: 'Changes', value: current.length, unit: 'count' },
    ],
    chart: {
      kind: 'line',
      unit: 'workDays',
      categories: context.periods.map((period) => period.label),
      series: [
        { name: 'Median', values: context.periods.map((p) => median(days(inPeriod(points, p)))) },
        { name: '85th percentile', values: context.periods.map((p) => percentile(days(inPeriod(points, p)), 85)) },
      ],
    },
    records: drillRecords(context, points, ({ request, days: value }) => ({
      key: `!${request.iid}`,
      title: request.title,
      value,
      unit: 'workDays',
      url: request.url,
      tag: request.projectId,
    })),
  };
}

export function deploymentFrequency(context: MetricContext): MetricData {
  const points = successfulDeployments(context);
  const perWeek = (interval: Interval) => {
    // Only the part of the interval that has already happened can hold deployments.
    const elapsed = Math.min(interval.end, context.now) - interval.start;
    return elapsed <= 0 ? null : within(points, interval).length / Math.max(1, elapsed / WEEK_MS);
  };

  return {
    unit: 'perWeek',
    headline: perWeek(context.interval),
    previous: perWeek(context.previous),
    secondary: [{ label: 'Deployments', value: within(points, context.interval).length, unit: 'count' }],
    chart: {
      kind: 'bar',
      unit: 'count',
      categories: context.periods.map((period) => period.label),
      series: [{ name: 'Deployments', values: context.periods.map((p) => inPeriod(points, p).length) }],
    },
    records: drillRecords(context, points, (deployment) => ({
      key: `#${deployment.id}`,
      title: `${deployment.projectId} @ ${deployment.ref}`,
      value: null,
      unit: null,
      url: deployment.url,
      tag: deployment.environment,
    })),
  };
}

/**
 * Attributes each incident to the latest successful deployment that finished before it was
 * triggered and no longer ago than the failure window.
 */
export function failedDeployments(
  deployments: Deployment[],
  incidents: Incident[],
  failureWindowHours: number,
): Map<Deployment, Incident> {
  const sorted = [...deployments].sort((a, b) => a.finishedAt - b.finishedAt);
  const failed = new Map<Deployment, Incident>();

  for (const incident of incidents) {
    const cause = sorted.findLast((deployment) => deployment.finishedAt <= incident.createdAt);
    if (cause && incident.createdAt - cause.finishedAt <= failureWindowHours * HOUR_MS && !failed.has(cause)) {
      failed.set(cause, incident);
    }
  }

  return failed;
}

export function changeFailureRate(context: MetricContext): MetricData {
  const points = successfulDeployments(context);
  const failed = failedDeployments(
    points.map((point) => point.item),
    relevantIncidents(context),
    context.options.failureWindowHours,
  );
  const rate = (selected: Point<Deployment>[]) =>
    percentage(selected.filter((point) => failed.has(point.item)).length, selected.length);
  const current = within(points, context.interval);

  return {
    unit: 'percent',
    headline: rate(current),
    previous: rate(within(points, context.previous)),
    secondary: [
      { label: 'Failed', value: current.filter((point) => failed.has(point.item)).length, unit: 'count' },
      { label: 'Deployments', value: current.length, unit: 'count' },
    ],
    chart: {
      kind: 'line',
      unit: 'percent',
      categories: context.periods.map((period) => period.label),
      series: [{ name: 'Failure rate', values: context.periods.map((p) => rate(inPeriod(points, p))) }],
    },
    records: drillRecords(context, points, (deployment) => ({
      key: `#${deployment.id}`,
      title: failed.get(deployment)?.title ?? `${deployment.projectId} @ ${deployment.ref}`,
      value: null,
      unit: null,
      url: failed.get(deployment)?.url ?? deployment.url,
      tag: failed.has(deployment) ? 'Failed' : 'OK',
    })),
  };
}

export function recoveryTime(context: MetricContext): MetricData {
  const incidents = relevantIncidents(context);
  const points: Point<Incident>[] = incidents
    .filter((incident) => incident.resolvedAt !== null)
    .map((incident) => ({ item: incident, at: incident.resolvedAt as number }));
  const hoursOf = (incident: Incident) => ((incident.resolvedAt as number) - incident.createdAt) / HOUR_MS;
  const hours = (selected: Point<Incident>[]) => selected.map((point) => hoursOf(point.item));
  const current = hours(within(points, context.interval));

  return {
    unit: 'hours',
    headline: median(current),
    previous: median(hours(within(points, context.previous))),
    secondary: [
      { label: 'Mean', value: mean(current), unit: 'hours' },
      { label: 'Resolved', value: current.length, unit: 'count' },
      { label: 'Open now', value: incidents.filter((i) => i.resolvedAt === null).length, unit: 'count' },
    ],
    chart: {
      kind: 'bar',
      unit: 'hours',
      categories: context.periods.map((period) => period.label),
      series: [{ name: 'Median recovery', values: context.periods.map((p) => median(hours(inPeriod(points, p)))) }],
    },
    records: drillRecords(context, points, (incident) => ({
      key: `#${incident.number}`,
      title: incident.title,
      value: hoursOf(incident),
      unit: 'hours',
      url: incident.url,
      tag: incident.priority ?? incident.urgency,
    })),
  };
}

export function escapedDefects(context: MetricContext): MetricData {
  const bugTypes = new Set(context.options.bugTypes.map((type) => type.toLowerCase()));
  const points = context.tickets
    .filter((ticket) => bugTypes.has(ticket.type.toLowerCase()))
    // Counted by creation date, also when grouped by sprint: a bug carried over is still one new bug.
    .map((ticket) => ({ item: ticket, at: ticket.createdAt }));
  const counts = context.periods.map((period) => inPeriod(points, period).length);

  return {
    unit: 'count',
    headline: within(points, context.interval).length,
    previous: within(points, context.previous).length,
    secondary: [{ label: 'Average per bar', value: counts.length ? sum(counts) / counts.length : null, unit: 'count' }],
    chart: {
      kind: 'bar',
      unit: 'count',
      categories: context.periods.map((period) => period.label),
      series: [{ name: 'Bugs', values: counts }],
    },
    records: drillRecords(context, points, (ticket) => ({
      key: ticket.key,
      title: ticket.summary,
      value: null,
      unit: null,
      url: context.ticketUrl(ticket.key),
      tag: ticket.status,
    })),
  };
}

export function reviewTurnaround(context: MetricContext): MetricData {
  const points: Point<MergeRequest>[] = context.mergeRequests
    .filter((mergeRequest) => mergeRequest.firstReviewAt !== null)
    .map((mergeRequest) => ({ item: mergeRequest, at: mergeRequest.firstReviewAt as number }));
  const hoursOf = (mr: MergeRequest) =>
    context.calculator.workingDaysBetween(Math.min(mr.readyAt, mr.firstReviewAt as number), mr.firstReviewAt as number) *
    context.calculator.hoursPerDay;
  const hours = (selected: Point<MergeRequest>[]) => selected.map((point) => hoursOf(point.item));
  const current = hours(within(points, context.interval));

  return {
    unit: 'workHours',
    headline: median(current),
    previous: median(hours(within(points, context.previous))),
    secondary: [
      { label: '85th percentile', value: percentile(current, 85), unit: 'workHours' },
      { label: 'Reviews', value: current.length, unit: 'count' },
    ],
    chart: {
      kind: 'line',
      unit: 'workHours',
      categories: context.periods.map((period) => period.label),
      series: [
        { name: 'Median', values: context.periods.map((p) => median(hours(inPeriod(points, p)))) },
        { name: '85th percentile', values: context.periods.map((p) => percentile(hours(inPeriod(points, p)), 85)) },
      ],
    },
    records: drillRecords(context, points, (mergeRequest) => ({
      key: `!${mergeRequest.iid}`,
      title: mergeRequest.title,
      value: hoursOf(mergeRequest),
      unit: 'workHours',
      url: mergeRequest.url,
      tag: mergeRequest.author,
    })),
  };
}

/** A change above this many lines is hard to review well. */
const LARGE_CHANGE_LINES = 400;

/** How big merged changes are. Large ones take longer to review and hide more mistakes. */
export function mergeRequestSize(context: MetricContext): MetricData {
  const points: Point<{ request: MergeRequest; lines: number }>[] = context.mergeRequests.flatMap((request) => {
    const { mergedAt, changedLines } = request;
    return mergedAt === null || changedLines === null
      ? []
      : [{ item: { request, lines: changedLines }, at: mergedAt }];
  });
  const sizes = (selected: typeof points) => selected.map((point) => point.item.lines);
  const current = sizes(within(points, context.interval));

  return {
    unit: 'lines',
    headline: median(current),
    previous: median(sizes(within(points, context.previous))),
    secondary: [
      { label: '85th percentile', value: percentile(current, 85), unit: 'lines' },
      {
        label: `Over ${LARGE_CHANGE_LINES} lines`,
        value: percentage(current.filter((lines) => lines > LARGE_CHANGE_LINES).length, current.length),
        unit: 'percent',
      },
      { label: 'Merged', value: current.length, unit: 'count' },
    ],
    chart: {
      kind: 'line',
      unit: 'lines',
      categories: context.periods.map((period) => period.label),
      series: [
        { name: 'Median', values: context.periods.map((p) => median(sizes(inPeriod(points, p)))) },
        { name: '85th percentile', values: context.periods.map((p) => percentile(sizes(inPeriod(points, p)), 85)) },
      ],
    },
    records: drillRecords(context, points, ({ request, lines }) => ({
      key: `!${request.iid}`,
      title: request.title,
      value: lines,
      unit: 'lines',
      url: request.url,
      tag: request.projectId,
    })),
  };
}

/** How much of the finished work went into fixing or redoing. */
export function reworkRate(context: MetricContext): MetricData {
  const bugTypes = new Set(context.options.bugTypes.map((type) => type.toLowerCase()));
  const isBug = (ticket: CompletedTicket) => bugTypes.has(ticket.type.toLowerCase());
  const isRework = (ticket: CompletedTicket) => isBug(ticket) || ticket.wasReopened;
  const points = completedTickets(context);
  const rate = (selected: Point<CompletedTicket>[]) =>
    percentage(selected.filter((point) => isRework(point.item)).length, selected.length);
  const current = within(points, context.interval);

  return {
    unit: 'percent',
    headline: rate(current),
    previous: rate(within(points, context.previous)),
    secondary: [
      { label: 'Bugs', value: current.filter((point) => isBug(point.item)).length, unit: 'count' },
      { label: 'Reopened', value: current.filter((point) => point.item.wasReopened).length, unit: 'count' },
      { label: 'Completed', value: current.length, unit: 'count' },
    ],
    chart: {
      kind: 'area',
      unit: 'percent',
      categories: context.periods.map((period) => period.label),
      series: [{ name: 'Rework share', values: context.periods.map((p) => rate(inPeriod(points, p))) }],
    },
    records: drillRecords(context, points, (ticket) => ({
      key: ticket.key,
      title: ticket.summary,
      value: null,
      unit: null,
      url: context.ticketUrl(ticket.key),
      tag: ticket.wasReopened ? 'Reopened' : isBug(ticket) ? 'Bug' : 'Other work',
    })),
  };
}
