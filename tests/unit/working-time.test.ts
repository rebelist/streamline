import { describe, expect, it } from 'vitest';
import { type WorkCalendar, WorkingTimeCalculator } from '../../src/domain/working-time';
import { HolidayCalendar } from '../../src/infrastructure/calendar/holiday-calendar';
import { at } from '../fixtures/builders';

const calendarOf = (...days: string[]): WorkCalendar => ({ isWorkingDay: (day) => days.includes(day) });
const calculatorFor = (calendar: WorkCalendar, timeZone = 'UTC') =>
  new WorkingTimeCalculator(calendar, { timeZone, startsAt: '09:00', endsAt: '17:00', hoursPerDay: 8 });
const between = (days: string[], start: string, end: string) =>
  calculatorFor(calendarOf(...days)).workingDaysBetween(at(start), at(end));

describe('WorkingTimeCalculator', () => {
  it('rejects a workday that does not start before it ends', () => {
    for (const [startsAt, endsAt] of [
      ['17:00', '09:00'],
      ['09:00', '09:00'],
    ] as const) {
      expect(
        () => new WorkingTimeCalculator(calendarOf(), { timeZone: 'UTC', startsAt, endsAt, hoursPerDay: 8 }),
      ).toThrow('Workday must start before it ends.');
    }
  });

  it('rejects a workday duration that is not positive', () => {
    for (const hoursPerDay of [0, -1]) {
      expect(
        () =>
          new WorkingTimeCalculator(calendarOf(), { timeZone: 'UTC', startsAt: '09:00', endsAt: '17:00', hoursPerDay }),
      ).toThrow('Workday duration must be positive.');
    }
  });

  it.each([
    ['within working hours', ['2025-05-05'], '2025-05-05T10:00Z', '2025-05-05T12:00Z', 0.25],
    ['starting before the workday', ['2025-05-06'], '2025-05-06T08:00Z', '2025-05-06T10:00Z', 0.125],
    ['ending after the workday', ['2025-05-07'], '2025-05-07T15:00Z', '2025-05-07T18:00Z', 0.25],
    ['on a non-working day', ['2025-05-08'], '2025-05-09T10:00Z', '2025-05-09T12:00Z', 0],
    ['across full working days', ['2025-05-12', '2025-05-13', '2025-05-14'], '2025-05-12T10:00Z', '2025-05-14T16:00Z', 2.75],
    ['across a weekend', ['2025-05-15', '2025-05-16', '2025-05-19'], '2025-05-15T09:00Z', '2025-05-19T17:00Z', 3],
    ['starting after the workday ends', ['2025-05-10'], '2025-05-10T18:00Z', '2025-05-10T19:00Z', 0],
    ['ending before the workday starts', ['2025-05-11'], '2025-05-11T07:00Z', '2025-05-11T08:00Z', 0],
    ['with two partial days', ['2025-05-23', '2025-05-24'], '2025-05-23T16:00Z', '2025-05-24T10:00Z', 0.25],
    ['starting on a non-working day', ['2025-05-27', '2025-05-28'], '2025-05-26T10:00Z', '2025-05-27T10:00Z', 0.125],
    ['ending on a non-working day', ['2025-05-29', '2025-05-30'], '2025-05-30T15:00Z', '2025-05-31T10:00Z', 0.25],
  ])('measures a span %s', (_name, days, start, end, expected) => {
    expect(between(days, start, end)).toBeCloseTo(expected, 6);
  });

  it('never counts more than one workday for a single date', () => {
    const calculator = new WorkingTimeCalculator(calendarOf('2025-05-05'), {
      timeZone: 'UTC',
      startsAt: '08:00',
      endsAt: '18:00',
      hoursPerDay: 8,
    });

    expect(calculator.workingDaysBetween(at('2025-05-05T08:00Z'), at('2025-05-05T18:00Z'))).toBe(1);
  });

  it('rejects a start after the end', () => {
    expect(() => between([], '2025-05-20T10:00Z', '2025-05-20T09:00Z')).toThrow('must not be after');
  });

  it('applies working hours in the configured time zone', () => {
    const calculator = calculatorFor(calendarOf('2025-05-05'), 'America/New_York');
    // 09:00 to 11:00 in New York, which is 13:00 to 15:00 UTC.
    expect(calculator.workingDaysBetween(at('2025-05-05T13:00Z'), at('2025-05-05T15:00Z'))).toBe(0.25);
    expect(calculator.workingDaysBetween(at('2025-05-05T09:00Z'), at('2025-05-05T11:00Z'))).toBe(0);
  });

  it('keeps full days intact across a daylight saving change', () => {
    const days = ['2025-03-28', '2025-03-31'];
    const calculator = calculatorFor(calendarOf(...days), 'Europe/Berlin');

    expect(calculator.workingDaysBetween(at('2025-03-28T08:00Z'), at('2025-03-31T15:00Z'))).toBe(2);
  });
});

describe('HolidayCalendar', () => {
  const weekdays = [1, 2, 3, 4, 5];

  it('skips weekends and public holidays', () => {
    const calendar = new HolidayCalendar('DE', weekdays);

    expect(calendar.isWorkingDay('2026-12-23')).toBe(true);
    expect(calendar.isWorkingDay('2026-12-25')).toBe(false);
    expect(calendar.isWorkingDay('2026-12-26')).toBe(false);
    expect(calendar.isWorkingDay('2027-01-01')).toBe(false);
    expect(calendar.isWorkingDay('2026-12-27')).toBe(false);
  });

  it('applies regional holidays only to that region', () => {
    // Epiphany is a holiday in Bavaria but not nationwide.
    expect(new HolidayCalendar('DE', weekdays).isWorkingDay('2026-01-06')).toBe(true);
    expect(new HolidayCalendar('DE-BY', weekdays).isWorkingDay('2026-01-06')).toBe(false);
  });

  it('rejects an unknown region', () => {
    expect(() => new HolidayCalendar('XX', weekdays)).toThrow('No public holiday calendar');
  });
});
