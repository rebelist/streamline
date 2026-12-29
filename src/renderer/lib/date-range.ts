import type { DateRange } from '../../shared/schemas';

export const RANGE_PRESETS: { value: DateRange['preset']; label: string }[] = [
  { value: '14d', label: '2W' },
  { value: '30d', label: '30D' },
  { value: '90d', label: '90D' },
  { value: '6m', label: '6M' },
  { value: '12m', label: '12M' },
  { value: 'custom', label: 'Custom' },
];

/** Today in the given time zone, as YYYY-MM-DD. */
export function today(timeZone: string, now = Date.now()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

function shift(isoDate: string, days: number, months = 0): string {
  const [year = 0, month = 1, day = 1] = isoDate.split('-').map(Number);
  const target = new Date(Date.UTC(year, month - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay) + days);
  return target.toISOString().slice(0, 10);
}

/** Turns a saved range into concrete first and last days, both included. */
export function resolveRange(range: DateRange, end: string): { from: string; to: string } {
  switch (range.preset) {
    case '14d':
      return { from: shift(end, -13), to: end };
    case '30d':
      return { from: shift(end, -29), to: end };
    case '90d':
      return { from: shift(end, -89), to: end };
    case '6m':
      return { from: shift(end, 1, -6), to: end };
    case '12m':
      return { from: shift(end, 1, -12), to: end };
    case 'custom': {
      const to = range.to ?? end;
      const from = range.from ?? shift(to, -89);
      return from <= to ? { from, to } : { from: to, to: from };
    }
  }
}
