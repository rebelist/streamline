import { describe, expect, it } from 'vitest';
import { previousInterval, rangeToInterval, resolveGranularity } from '../../src/domain/periods';
import { buildSprintReport } from '../../src/domain/sprint-report';
import { percentile } from '../../src/domain/statistics';
import { analyzeTicket } from '../../src/domain/ticket-lifecycle';
import { at, calculator, sprint, ticket, workflow } from '../fixtures/builders';

const completedAt = (key: string, completed: string, extra = {}) =>
  analyzeTicket(
    ticket(
      key,
      [
        ['2025-05-06T09:00Z', 'In Progress'],
        [completed, 'Done'],
      ],
      { createdAt: at('2025-05-01T09:00Z'), ...extra },
    ),
    workflow,
  );

const report = (tickets: ReturnType<typeof completedAt>[], sprintCloseTime = '') =>
  buildSprintReport({
    sprint: sprint(),
    tickets,
    calculator,
    now: at('2025-06-01T00:00Z'),
    sprintCloseTime,
    ticketUrl: () => null,
  });

describe('buildSprintReport', () => {
  it('counts throughput and velocity only for work resolved before the sprint closed', () => {
    const result = report([
      completedAt('A-1', '2025-05-14T12:00Z', { storyPoints: 3 }),
      completedAt('A-2', '2025-05-16T14:00Z', { storyPoints: 5 }),
      completedAt('A-3', '2025-05-19T10:00Z', { storyPoints: 3 }),
    ]);

    expect(result.completed).toEqual({ count: 2, points: 8 });
    expect(result.velocity).toBe(8);
    expect(result.carryOver).toEqual({ count: 1, points: 3 });
    expect(result.predictability).toBeCloseTo(66.67, 1);
  });

  it('can count work up to a configured closing time on the closing day', () => {
    const tickets = [completedAt('A-1', '2025-05-16T17:30Z')];

    expect(report(tickets).completed.count).toBe(0);
    expect(report(tickets, '18:00').completed.count).toBe(1);
  });

  it('separates planned work from work added after the start', () => {
    const result = report([
      completedAt('A-1', '2025-05-07T12:00Z'),
      completedAt('A-2', '2025-05-07T12:00Z', {
        sprintAdditions: [{ sprintId: 1, at: at('2025-05-08T09:00Z') }],
      }),
    ]);

    expect(result.committed.count).toBe(1);
    expect(result.added.count).toBe(1);
  });

  it('counts carried-over work in the sprint cycle time', () => {
    const spillover = analyzeTicket(
      ticket('A-1', [
        ['2025-04-20T09:00Z', 'In Progress'],
        ['2025-05-07T17:00Z', 'Done'],
      ]),
      workflow,
    );
    const result = report([spillover, completedAt('A-2', '2025-05-07T17:00Z')]);

    // Thirteen working days for the carried-over ticket and two for the other.
    expect(result.medianCycleTime).toBe(7.5);
    expect(result.completed.count).toBe(2);
  });

  it('handles an empty sprint', () => {
    const result = report([]);

    expect(result.velocity).toBe(0);
    expect(result.predictability).toBeNull();
    expect(result.medianCycleTime).toBeNull();
  });
});

describe('periods', () => {
  it('treats both selected dates as inclusive', () => {
    expect(rangeToInterval('2025-05-05', '2025-05-05', 'Europe/Berlin')).toEqual({
      start: at('2025-05-04T22:00Z'),
      end: at('2025-05-05T22:00Z'),
    });
  });

  it('compares with the same number of calendar days just before', () => {
    expect(previousInterval('2025-05-08', '2025-05-14', 'UTC')).toEqual({
      start: at('2025-05-01T00:00Z'),
      end: at('2025-05-08T00:00Z'),
    });
  });

  it('chooses a bucket size from the length of the range', () => {
    const resolve = (from: string, to: string) => resolveGranularity('auto', rangeToInterval(from, to, 'UTC'));

    expect(resolve('2025-05-01', '2025-05-31')).toBe('day');
    expect(resolve('2025-01-01', '2025-03-31')).toBe('week');
    expect(resolve('2025-01-01', '2025-12-31')).toBe('month');
  });
});

describe('percentile', () => {
  it('interpolates between values', () => {
    expect(percentile([1, 2, 3, 4], 50)).toBe(2.5);
    expect(percentile([10], 85)).toBe(10);
    expect(percentile([], 85)).toBeNull();
  });
});
