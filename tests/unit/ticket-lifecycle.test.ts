import { describe, expect, it } from 'vitest';
import { analyzeTicket } from '../../src/domain/ticket-lifecycle';
import { at, ticket, workflow } from '../fixtures/builders';

const analyze = (...args: Parameters<typeof ticket>) => analyzeTicket(ticket(...args), workflow);

describe('analyzeTicket', () => {
  it('starts when work begins and completes at the following done', () => {
    const result = analyze('A-1', [
      ['2025-05-06T10:00Z', 'In Progress'],
      ['2025-05-07T10:00Z', 'Done'],
    ]);

    expect(result.startedAt).toBe(at('2025-05-06T10:00Z'));
    expect(result.completedAt).toBe(at('2025-05-07T10:00Z'));
    expect(result.isInProgress).toBe(false);
  });

  it('does not restart the clock when moving between in-progress statuses', () => {
    const result = analyze('A-1', [
      ['2025-05-06T10:00Z', 'In Progress'],
      ['2025-05-07T10:00Z', 'In Review'],
      ['2025-05-08T10:00Z', 'Done'],
    ]);

    expect(result.startedAt).toBe(at('2025-05-06T10:00Z'));
  });

  it('counts a reopened ticket from its first start to its last done', () => {
    const result = analyze('A-1', [
      ['2025-05-06T10:00Z', 'In Progress'],
      ['2025-05-07T10:00Z', 'Done'],
      ['2025-05-08T10:00Z', 'In Progress'],
      ['2025-05-09T10:00Z', 'Done'],
    ]);

    expect(result.startedAt).toBe(at('2025-05-06T10:00Z'));
    expect(result.completedAt).toBe(at('2025-05-09T10:00Z'));
    expect(result.activeIntervals).toHaveLength(2);
  });

  it('takes the latest completion when a ticket is reopened and closed again', () => {
    const result = analyze('A-1', [
      ['2025-05-06T10:00Z', 'In Progress'],
      ['2025-05-07T10:00Z', 'Done'],
      ['2025-05-08T10:00Z', 'To Do'],
      ['2025-05-12T10:00Z', 'Done'],
    ]);

    expect(result.completedAt).toBe(at('2025-05-12T10:00Z'));
  });

  it('is not completed while a reopened ticket is back in the backlog', () => {
    const result = analyze('A-1', [
      ['2025-05-06T10:00Z', 'In Progress'],
      ['2025-05-07T10:00Z', 'Done'],
      ['2025-05-08T10:00Z', 'To Do'],
    ]);

    expect(result.completedAt).toBeNull();
    expect(result.isInProgress).toBe(false);
  });

  it('completes a ticket that skipped in progress, without a start', () => {
    const result = analyze('A-1', [['2025-05-07T10:00Z', 'Done']]);

    expect(result.startedAt).toBeNull();
    expect(result.completedAt).toBe(at('2025-05-07T10:00Z'));
  });

  it('counts a ticket created directly in progress from its creation', () => {
    const result = analyze('A-1', [], { status: 'In Progress' });

    expect(result.startedAt).toBe(at('2025-05-05T09:00Z'));
    expect(result.activeIntervals).toEqual([{ start: at('2025-05-05T09:00Z'), end: Infinity }]);
  });

  it('matches status names without regard to case', () => {
    const result = analyze('A-1', [['2025-05-06T10:00Z', 'IN PROGRESS']]);

    expect(result.isInProgress).toBe(true);
  });
});
