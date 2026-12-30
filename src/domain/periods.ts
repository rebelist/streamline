import { DateTime } from 'luxon';
import type { Granularity } from '../shared/schemas';
import type { Sprint, SprintMember } from './entities';
import type { Interval } from './ticket-lifecycle';

/** One bucket on a chart's time axis. */
export interface Period extends Interval {
  label: string;
  /** Set for sprint periods, where ticket metrics follow membership and not only dates. */
  ticketKeys?: ReadonlySet<string>;
  /** Set for sprint periods: a ticket finished after this moment does not count for the sprint. */
  ticketCutoff?: number;
}

const startOfDate = (isoDate: string, timeZone: string) =>
  DateTime.fromISO(isoDate, { zone: timeZone }).startOf('day');

/** The selected calendar dates, both inclusive, as a half-open interval. */
export function rangeToInterval(from: string, to: string, timeZone: string): Interval {
  return {
    start: startOfDate(from, timeZone).toMillis(),
    end: startOfDate(to, timeZone).plus({ days: 1 }).toMillis(),
  };
}

/** The interval with the same number of days that ends where the selected one starts. */
export function previousInterval(from: string, to: string, timeZone: string): Interval {
  const first = startOfDate(from, timeZone);
  const days = Math.round(startOfDate(to, timeZone).diff(first, 'days').days) + 1;
  return { start: first.minus({ days }).toMillis(), end: first.toMillis() };
}

export type CalendarGranularity = 'day' | 'week' | 'month';

export function resolveGranularity(granularity: Granularity, interval: Interval): CalendarGranularity | 'sprint' {
  if (granularity !== 'auto') {
    return granularity;
  }
  const days = (interval.end - interval.start) / 86_400_000;
  if (days <= 31.5) {
    return 'day';
  }
  return days <= 190 ? 'week' : 'month';
}

const LABEL_FORMATS: Record<CalendarGranularity, string> = { day: 'd LLL', week: 'd LLL', month: 'LLL yyyy' };

export function calendarPeriods(interval: Interval, granularity: CalendarGranularity, timeZone: string): Period[] {
  const periods: Period[] = [];
  let cursor = DateTime.fromMillis(interval.start, { zone: timeZone }).startOf(granularity);

  while (cursor.toMillis() < interval.end) {
    const next = cursor.plus({ [`${granularity}s`]: 1 });
    const start = Math.max(cursor.toMillis(), interval.start);
    periods.push({
      label: DateTime.fromMillis(start, { zone: timeZone }).setLocale('en-GB').toFormat(LABEL_FORMATS[granularity]),
      start,
      end: Math.min(next.toMillis(), interval.end),
    });
    cursor = next;
  }

  return periods;
}

/** One period per started sprint that overlaps the interval, oldest first. */
export function sprintPeriods(
  sprints: Sprint[],
  members: SprintMember[],
  interval: Interval,
  now: number,
  cutoffOf: (sprint: Sprint) => number = (sprint) => sprint.completedAt ?? now,
): Period[] {
  const keysBySprint = new Map<number, Set<string>>();
  for (const member of members) {
    const keys = keysBySprint.get(member.sprintId) ?? new Set<string>();
    keys.add(member.ticketKey);
    keysBySprint.set(member.sprintId, keys);
  }

  return sprints
    .flatMap((sprint) => {
      if (sprint.startedAt === null) {
        return [];
      }
      const end = sprint.completedAt ?? Math.max(now, sprint.startedAt) + 1;
      if (end <= interval.start || sprint.startedAt >= interval.end) {
        return [];
      }
      return [
        {
          label: sprint.name,
          start: sprint.startedAt,
          end,
          ticketKeys: keysBySprint.get(sprint.id) ?? new Set(),
          ticketCutoff: cutoffOf(sprint),
        },
      ];
    })
    .sort((a, b) => a.start - b.start);
}
