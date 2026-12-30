import { describe, expect, it } from 'vitest';
import { GUIDES } from '../../src/renderer/features/metrics/guide';
import { RANGE_PRESETS, resolveRange, today } from '../../src/renderer/lib/date-range';
import { changeSince, formatDate, formatDateTime, formatNumber, formatValue } from '../../src/renderer/lib/format';
import { METRIC_IDS } from '../../src/shared/metrics';

describe('date ranges', () => {
  it('turns each preset into a first and last day', () => {
    const from = (preset: '14d' | '30d' | '90d' | '6m' | '12m') => resolveRange({ preset }, '2026-08-31').from;

    expect([from('14d'), from('30d'), from('90d'), from('6m'), from('12m')]).toEqual([
      '2026-08-18',
      '2026-08-02',
      '2026-06-03',
      // February has no 31st, so six months back starts on 1 March.
      '2026-03-01',
      '2025-09-01',
    ]);
    expect(RANGE_PRESETS.map((preset) => preset.value)).toContain('custom');
  });

  it('completes and orders a custom range', () => {
    const end = '2026-12-31';

    expect(resolveRange({ preset: 'custom' }, end)).toEqual({ from: '2026-10-03', to: end });
    expect(resolveRange({ preset: 'custom', from: '2026-05-10', to: '2026-05-01' }, end)).toEqual({
      from: '2026-05-01',
      to: '2026-05-10',
    });
  });

  it('knows which day it is in the chosen time zone', () => {
    const lateEvening = Date.parse('2026-12-31T23:30Z');

    expect(today('Europe/Berlin', lateEvening)).toBe('2027-01-01');
    expect(today('UTC', lateEvening)).toBe('2026-12-31');
  });
});

describe('formatting', () => {
  it('writes values with their unit', () => {
    expect(formatValue(null, 'count')).toBe('–');
    expect(formatValue(12.34, 'workDays')).toBe('12.3 d');
    expect(formatValue(45, 'percent')).toBe('45%');
    expect(formatValue(7, 'count')).toBe('7');
    expect(formatNumber(1234.5)).toBe('1,235');
  });

  it('compares with the previous period only when that is possible', () => {
    expect(changeSince(5, 10)).toBe(-50);
    expect(changeSince(null, 10)).toBeNull();
    expect(changeSince(5, null)).toBeNull();
    expect(changeSince(5, 0)).toBeNull();
  });

  it('writes dates in the chosen time zone', () => {
    const moment = Date.parse('2026-12-31T23:30Z');

    expect(formatDate(null, 'UTC')).toBe('–');
    expect(formatDate(moment, 'Europe/Berlin')).toBe('1 Jan 2027');
    expect(formatDateTime(moment, 'UTC')).toContain('23:30');
  });
});

describe('metric guides', () => {
  it('explains every metric, and only points to metrics that exist', () => {
    expect(Object.keys(GUIDES).sort()).toEqual([...METRIC_IDS].sort());
    for (const guide of Object.values(GUIDES)) {
      expect(guide.related.every((id) => METRIC_IDS.includes(id))).toBe(true);
      expect(guide.sources.every((source) => source.url.startsWith('https://'))).toBe(true);
    }
  });
});
