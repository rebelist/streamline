import { describe, expect, it } from 'vitest';
import { checkTickets } from '../../src/domain/ticket-checks';
import { analyzeTicket } from '../../src/domain/ticket-lifecycle';
import { at, calculator, mergeRequest, ticket, workflow } from '../fixtures/builders';

const check = (moves: [string, string][], code: string | null = null) =>
  checkTickets({
    tickets: [analyzeTicket(ticket('A-1', moves), workflow)],
    mergeRequests: code ? [{ ...mergeRequest(1, code, null), title: 'a-1: the change' }] : [],
    workflow,
    interval: { start: at('2025-05-01T00:00Z'), end: at('2025-06-01T00:00Z') },
    calculator,
    ticketUrl: () => null,
  }).map((found) => found.kind);

describe('checkTickets', () => {
  it('says nothing about a ticket that moved through the board normally', () => {
    const moves: [string, string][] = [
      ['2025-05-06T09:00Z', 'In Progress'],
      ['2025-05-07T09:00Z', 'Code Review'],
      // Back from review is normal work, not waiting.
      ['2025-05-07T11:00Z', 'In Progress'],
      ['2025-05-08T09:00Z', 'Done'],
    ];

    expect(check(moves, '2025-05-07T09:00Z')).toEqual([]);
  });

  it('finds a ticket dragged to done, with or without passing in progress', () => {
    expect(check([['2025-05-06T09:00Z', 'In Progress'], ['2025-05-06T09:01Z', 'Done']])).toEqual(['instant']);
    expect(check([['2025-05-06T09:00Z', 'Done']])).toEqual(['instant']);
  });

  it('finds code written well before the ticket was started', () => {
    const moves: [string, string][] = [
      ['2025-05-08T09:00Z', 'In Progress'],
      ['2025-05-09T09:00Z', 'Done'],
    ];

    expect(check(moves, '2025-05-06T09:00Z')).toEqual(['codeFirst']);
  });

  it('finds work sent back to where it was started from, and reopened work', () => {
    const moves: [string, string][] = [
      ['2025-05-06T09:00Z', 'In Progress'],
      ['2025-05-07T09:00Z', 'To Do'],
      ['2025-05-08T09:00Z', 'In Progress'],
      ['2025-05-09T09:00Z', 'Done'],
      ['2025-05-12T09:00Z', 'In Progress'],
      ['2025-05-13T09:00Z', 'Done'],
    ];

    expect(check(moves)).toEqual(['sentBack', 'reopened']);
  });
});
