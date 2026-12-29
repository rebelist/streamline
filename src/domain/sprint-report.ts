import { DateTime } from 'luxon';
import type { SprintDetail, SprintTicketRow, SprintTotals } from '../shared/types';
import type { Sprint } from './entities';
import { median, percentage, sum } from './statistics';
import type { AnalyzedTicket } from './ticket-lifecycle';
import type { WorkingTimeCalculator } from './working-time';

/** Tickets moved in moments after the start button still count as planned. */
const COMMITMENT_GRACE_MS = 5 * 60_000;

export interface SprintReportInput {
  sprint: Sprint;
  /** The tickets that belong to the sprint. */
  tickets: AnalyzedTicket[];
  calculator: WorkingTimeCalculator;
  now: number;
  /** `HH:MM`, or empty to use the moment the sprint was completed. */
  sprintCloseTime: string;
  ticketUrl(key: string): string | null;
}

/** The moment after which finished work no longer counts for the sprint. */
export function sprintCutoff(sprint: Sprint, sprintCloseTime: string, timeZone: string, now: number): number {
  if (sprint.completedAt === null) {
    return now;
  }
  if (!sprintCloseTime) {
    return sprint.completedAt;
  }
  const [hour, minute] = sprintCloseTime.split(':').map(Number);
  return DateTime.fromMillis(sprint.completedAt, { zone: timeZone }).set({ hour, minute }).toMillis();
}

function totals(rows: SprintTicketRow[]): SprintTotals {
  return { count: rows.length, points: sum(rows.map((row) => row.storyPoints ?? 0)) };
}

export function buildSprintReport(input: SprintReportInput): SprintDetail {
  const { sprint, calculator, now } = input;
  const cutoff = sprintCutoff(sprint, input.sprintCloseTime, calculator.timeZone, now);
  const cycleTimesInSprint: number[] = [];

  const tickets = input.tickets.map((ticket): SprintTicketRow => {
    const addedAt =
      ticket.sprintAdditions.find((addition) => addition.sprintId === sprint.id)?.at ?? ticket.createdAt;
    const completed = ticket.completedAt !== null && ticket.completedAt <= cutoff;
    let cycleTime: number | null = null;

    if (completed && ticket.startedAt !== null) {
      const completedAt = ticket.completedAt as number;
      cycleTime = calculator.workingDaysBetween(Math.min(ticket.startedAt, completedAt), completedAt);
      // Carried-over work counts too: leaving it out would hide the slowest tickets.
      cycleTimesInSprint.push(cycleTime);
    }

    return {
      key: ticket.key,
      summary: ticket.summary,
      type: ticket.type,
      status: ticket.status,
      storyPoints: ticket.storyPoints,
      cycleTime,
      committed: sprint.startedAt === null || addedAt <= sprint.startedAt + COMMITMENT_GRACE_MS,
      completed,
      url: input.ticketUrl(ticket.key),
    };
  });

  const committed = tickets.filter((row) => row.committed);
  const completed = tickets.filter((row) => row.completed);

  return {
    ...sprint,
    committed: totals(committed),
    completed: totals(completed),
    carryOver: totals(tickets.filter((row) => !row.completed)),
    added: totals(tickets.filter((row) => !row.committed)),
    velocity: totals(completed).points,
    predictability: percentage(committed.filter((row) => row.completed).length, committed.length),
    medianCycleTime: median(cycleTimesInSprint),
    tickets: tickets.sort((a, b) => a.key.localeCompare(b.key, 'en', { numeric: true })),
  };
}
