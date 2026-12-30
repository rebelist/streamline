import type { Unit } from '../../shared/metrics';

const SUFFIX: Record<Unit, string> = {
  workDays: 'd',
  workHours: 'h',
  hours: 'h',
  count: '',
  percent: '%',
  perWeek: '/wk',
  lines: 'lines',
};

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: Math.abs(value) >= 100 ? 0 : 1 }).format(value);
}

export function formatValue(value: number | null, unit: Unit): string {
  if (value === null) {
    return '–';
  }
  const suffix = SUFFIX[unit];
  return `${formatNumber(value)}${unit === 'percent' || !suffix ? suffix : ` ${suffix}`}`;
}

/** Relative change against the previous period, in percent. Null when it cannot be compared. */
export function changeSince(current: number | null, previous: number | null): number | null {
  if (current === null || previous === null || previous === 0) {
    return null;
  }
  return ((current - previous) / Math.abs(previous)) * 100;
}

export function formatDate(ms: number | null, timeZone: string): string {
  if (ms === null) {
    return '–';
  }
  return new Intl.DateTimeFormat('en-GB', { timeZone, day: 'numeric', month: 'short', year: 'numeric' }).format(ms);
}

export function formatDateTime(ms: number, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(ms);
}
