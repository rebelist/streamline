import { DateTime } from 'luxon';
import type { MetricData } from '../../shared/types';
import { mean, median, percentile, sum } from '../statistics';
import type { AnalyzedTicket, Interval } from '../ticket-lifecycle';
import { drillRecords, inPeriod, type MetricContext, type Point, within } from './context';

export type CompletedTicket = AnalyzedTicket & { completedAt: number };

export function completedTickets(context: MetricContext): Point<CompletedTicket>[] {
  return context.tickets
    .filter((ticket): ticket is CompletedTicket => ticket.completedAt !== null)
    .map((ticket) => ({ item: ticket, at: ticket.completedAt, ticketKey: ticket.key }));
}

export function cycleTimeOf(context: MetricContext, ticket: CompletedTicket): number | null {
  return ticket.startedAt === null
    ? null
    : context.calculator.workingDaysBetween(Math.min(ticket.startedAt, ticket.completedAt), ticket.completedAt);
}

export function leadTimeOf(context: MetricContext, ticket: CompletedTicket): number {
  return context.calculator.workingDaysBetween(Math.min(ticket.createdAt, ticket.completedAt), ticket.completedAt);
}

/** Median and 85th percentile of a duration, over the periods and the selected range. */
function durationMetric(
  context: MetricContext,
  measure: (ticket: CompletedTicket) => number | null,
): MetricData {
  const durations = new Map<string, number>();
  const points = completedTickets(context).filter((point) => {
    const duration = measure(point.item);
    if (duration === null) {
      return false;
    }
    durations.set(point.item.key, duration);
    return true;
  });
  const valuesOf = (selected: Point<CompletedTicket>[]) => selected.map((point) => durations.get(point.item.key) ?? 0);

  const current = valuesOf(within(points, context.interval));
  return {
    unit: 'workDays',
    headline: median(current),
    previous: median(valuesOf(within(points, context.previous))),
    secondary: [
      { label: '85th percentile', value: percentile(current, 85), unit: 'workDays' },
      { label: 'Tickets', value: current.length, unit: 'count' },
    ],
    chart: {
      kind: 'line',
      unit: 'workDays',
      categories: context.periods.map((period) => period.label),
      series: [
        { name: 'Median', values: context.periods.map((p) => median(valuesOf(inPeriod(points, p)))) },
        {
          name: '85th percentile',
          values: context.periods.map((p) => percentile(valuesOf(inPeriod(points, p)), 85)),
        },
      ],
    },
    records: drillRecords(context, points, (ticket) => ({
      key: ticket.key,
      title: ticket.summary,
      value: durations.get(ticket.key) ?? null,
      unit: 'workDays',
      url: context.ticketUrl(ticket.key),
      tag: ticket.type,
    })),
  };
}

export function leadTime(context: MetricContext): MetricData {
  return durationMetric(context, (ticket) => leadTimeOf(context, ticket));
}

export function cycleTime(context: MetricContext): MetricData {
  return durationMetric(context, (ticket) => cycleTimeOf(context, ticket));
}

export function throughput(context: MetricContext): MetricData {
  const points = completedTickets(context);
  const counts = context.periods.map((period) => inPeriod(points, period).length);

  return {
    unit: 'count',
    headline: within(points, context.interval).length,
    previous: within(points, context.previous).length,
    secondary: [{ label: 'Average per bar', value: mean(counts), unit: 'count' }],
    chart: {
      kind: 'bar',
      unit: 'count',
      categories: context.periods.map((period) => period.label),
      series: [{ name: 'Completed', values: counts }],
    },
    records: drillRecords(context, points, (ticket) => ({
      key: ticket.key,
      title: ticket.summary,
      value: ticket.storyPoints,
      unit: null,
      url: context.ticketUrl(ticket.key),
      tag: ticket.type,
    })),
  };
}

const isActiveAt = (ticket: AnalyzedTicket, at: number) =>
  ticket.activeIntervals.some((interval) => interval.start <= at && at < interval.end);

export function workInProgress(context: MetricContext): MetricData {
  const activeAt = (at: number) => context.tickets.filter((ticket) => isActiveAt(ticket, at));
  const timeZoneDays = (interval: Interval) => {
    const moments: number[] = [];
    // The last millisecond of each day, stepping by calendar day so that clock changes are handled.
    let day = DateTime.fromMillis(interval.start, { zone: context.calculator.timeZone }).startOf('day');
    while (day.toMillis() < Math.min(interval.end, context.now)) {
      const endOfDay = Math.min(day.endOf('day').toMillis(), context.now);
      if (context.calculator.isWorkingDayAt(endOfDay)) {
        moments.push(endOfDay);
      }
      day = day.plus({ days: 1 });
    }
    return moments;
  };
  const averageOver = (interval: Interval) => mean(timeZoneDays(interval).map((at) => activeAt(at).length));

  const records = context.periods.flatMap((period, bucket) => {
    if (period.start > context.now) {
      return [];
    }
    const at = Math.min(period.end - 1, context.now);
    return activeAt(at).map((ticket) => ({
      bucket,
      key: ticket.key,
      title: ticket.summary,
      value: null,
      unit: null,
      at,
      url: context.ticketUrl(ticket.key),
      tag: ticket.type,
    }));
  });

  return {
    unit: 'count',
    headline: averageOver(context.interval),
    previous: averageOver(context.previous),
    secondary: [
      { label: 'In progress now', value: context.tickets.filter((t) => t.isInProgress).length, unit: 'count' },
    ],
    chart: {
      kind: 'area',
      unit: 'count',
      categories: context.periods.map((period) => period.label),
      series: [{ name: 'Average WIP', values: context.periods.map(averageOver) }],
    },
    records,
  };
}

const RANKING_SIZE = 12;
/** How far back finished tickets are looked at to say what a usual cycle time is. */
const RECENT_DAYS = 90;

/**
 * The working days a finished ticket spent in each status, from the first time work started until it was done.
 * Unlike Cycle Time, going back to an earlier status does not restart the clock.
 */
function daysByStatus(context: MetricContext, ticket: CompletedTicket): Map<string, number> | null {
  const start = ticket.activeIntervals[0]?.start;
  if (start === undefined || start > ticket.completedAt) {
    return null;
  }
  const done = new Set(context.options.workflow.doneStatuses.map((status) => status.toLowerCase()));
  const days = new Map<string, number>();
  let status = ticket.transitions[0]?.from ?? ticket.status;
  let since = ticket.createdAt;
  for (const change of [...ticket.transitions, { at: ticket.completedAt, to: ticket.status }]) {
    const from = Math.max(since, start);
    const to = Math.min(change.at, ticket.completedAt);
    if (to > from && !done.has(status.toLowerCase())) {
      days.set(status, (days.get(status) ?? 0) + context.calculator.workingDaysBetween(from, to));
    }
    status = change.to;
    since = change.at;
  }
  return days;
}

export function timeInStatus(context: MetricContext): MetricData {
  const points = completedTickets(context).flatMap((point) => {
    const days = daysByStatus(context, point.item);
    return days ? [{ ...point, item: { ticket: point.item, days } }] : [];
  });
  const totalOf = (days: Map<string, number>) => sum([...days.values()]);
  const averageTotal = (selected: typeof points) => mean(selected.map((point) => totalOf(point.item.days)));

  const current = within(points, context.interval);
  // Spellings that differ only in case are one status.
  const names = new Map<string, string>();
  const totals = new Map<string, number>();
  for (const point of current) {
    for (const [status, days] of point.item.days) {
      const id = status.toLowerCase();
      names.set(id, names.get(id) ?? status);
      totals.set(id, (totals.get(id) ?? 0) + days);
    }
  }
  const ranked = [...totals]
    .map(([id, total]) => ({ id, name: names.get(id) ?? id, average: total / current.length }))
    .sort((a, b) => b.average - a.average)
    .slice(0, RANKING_SIZE);
  const slowest = ranked[0];

  return {
    unit: 'workDays',
    headline: averageTotal(current),
    previous: averageTotal(within(points, context.previous)),
    secondary: [
      ...(slowest
        ? [{ label: `Slowest: ${slowest.name}`, value: slowest.average, unit: 'workDays' as const }]
        : []),
      { label: 'Tickets', value: current.length, unit: 'count' },
    ],
    chart: {
      kind: 'ranking',
      unit: 'workDays',
      categories: ranked.map((status) => status.name),
      series: [{ name: 'Average per ticket', values: ranked.map((status) => status.average) }],
    },
    records: current
      .flatMap(({ item: { ticket, days } }) =>
        [...days].map(([status, value]) => ({
          bucket: ranked.findIndex((entry) => entry.id === status.toLowerCase()),
          key: ticket.key,
          title: ticket.summary,
          value,
          unit: 'workDays' as const,
          at: ticket.completedAt,
          url: context.ticketUrl(ticket.key),
          tag: status,
        })),
      )
      .sort((a, b) => b.value - a.value),
  };
}

/** The age that 85 of 100 recently finished tickets stayed under. A ticket older than this needs attention. */
function usualAge(context: MetricContext): number | null {
  const since = context.now - RECENT_DAYS * 86_400_000;
  const recent = completedTickets(context)
    .filter((point) => point.at >= since && point.at <= context.now)
    .map((point) => cycleTimeOf(context, point.item))
    .filter((days) => days !== null);
  return percentile(recent, 85);
}

export function workItemAge(context: MetricContext): MetricData {
  const items = context.tickets
    .filter((ticket) => ticket.isInProgress && ticket.startedAt !== null)
    .map((ticket) => ({
      ticket,
      age: context.calculator.workingDaysBetween(Math.min(ticket.startedAt as number, context.now), context.now),
    }))
    .sort((a, b) => b.age - a.age);
  const oldest = items.slice(0, RANKING_SIZE);
  const ages = items.map((item) => item.age);
  const limit = usualAge(context);

  return {
    unit: 'workDays',
    headline: median(ages),
    previous: null,
    secondary: [
      { label: 'Oldest', value: ages[0] ?? null, unit: 'workDays' },
      { label: 'In progress', value: items.length, unit: 'count' },
      ...(limit === null
        ? []
        : [{ label: 'Over the usual', value: ages.filter((age) => age > limit).length, unit: 'count' as const }]),
    ],
    chart: {
      kind: 'ranking',
      unit: 'workDays',
      categories: oldest.map((item) => item.ticket.key),
      series: [{ name: 'Age', values: oldest.map((item) => item.age) }],
      ...(limit === null ? {} : { reference: { label: '85% finish within', value: limit } }),
    },
    records: items.map(({ ticket, age }, index) => ({
      bucket: index < RANKING_SIZE ? index : -1,
      key: ticket.key,
      title: ticket.summary,
      value: age,
      unit: 'workDays' as const,
      at: ticket.startedAt as number,
      url: context.ticketUrl(ticket.key),
      tag: ticket.status,
    })),
  };
}
