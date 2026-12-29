import type { DrillRecord } from '../../shared/types';
import type { Unit } from '../../shared/metrics';
import type { Deployment, Incident, MergeRequest } from '../entities';
import type { Period } from '../periods';
import type { AnalyzedTicket, Interval, Workflow } from '../ticket-lifecycle';
import type { WorkingTimeCalculator } from '../working-time';

export interface MetricContext {
  interval: Interval;
  previous: Interval;
  periods: Period[];
  now: number;
  calculator: WorkingTimeCalculator;
  tickets: AnalyzedTicket[];
  deployments: Deployment[];
  incidents: Incident[];
  mergeRequests: MergeRequest[];
  options: {
    bugTypes: string[];
    failureWindowHours: number;
    incidentUrgency: 'all' | 'high';
    countedIncidents: 'all' | 'prioritized';
    priorities: string[];
    workflow: Workflow;
  };
  ticketUrl(key: string): string | null;
}

/** Something that happened at one moment and can be counted or measured. */
export interface Point<T> {
  item: T;
  at: number;
  /** Ticket key, when the point is a ticket. */
  ticketKey?: string;
}

export function within<T>(points: Point<T>[], interval: Interval): Point<T>[] {
  return points.filter((point) => point.at >= interval.start && point.at < interval.end);
}

export function inPeriod<T>(points: Point<T>[], period: Period): Point<T>[] {
  const keys = period.ticketKeys;
  if (!keys) {
    return within(points, period);
  }
  // In a sprint, work finished just before the official start still belongs to it.
  // The sprint's close time applies to finished tickets only, not to deployments or incidents.
  const cutoff = period.ticketCutoff ?? period.end - 1;
  return points.filter((point) =>
    point.ticketKey === undefined
      ? point.at >= period.start && point.at < period.end
      : point.at <= cutoff && keys.has(point.ticketKey),
  );
}

export interface RecordDetails {
  key: string;
  title: string;
  value: number | null;
  unit: Unit | null;
  url: string | null;
  series?: number;
  tag?: string;
}

/**
 * The records to show on click-through: everything on the chart, plus everything inside the
 * selected range that counts towards the headline.
 */
export function drillRecords<T>(
  context: MetricContext,
  points: Point<T>[],
  describe: (item: T) => RecordDetails,
): DrillRecord[] {
  const bucketOf = new Map<Point<T>, number>();
  context.periods.forEach((period, index) => {
    for (const point of inPeriod(points, period)) {
      if (!bucketOf.has(point)) {
        bucketOf.set(point, index);
      }
    }
  });
  for (const point of within(points, context.interval)) {
    if (!bucketOf.has(point)) {
      bucketOf.set(point, -1);
    }
  }

  return [...bucketOf.entries()]
    .sort(([a], [b]) => b.at - a.at)
    .map(([point, bucket]) => ({ bucket, at: point.at, ...describe(point.item) }));
}
