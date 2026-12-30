import type { TicketCheck, TicketCheckKind } from '../shared/types';
import type { MergeRequest } from './entities';
import type { AnalyzedTicket, Interval, Workflow } from './ticket-lifecycle';
import type { WorkingTimeCalculator } from './working-time';

/** Finishing this soon after starting means the board was updated after the work, not during it. */
const INSTANT_MS = 10 * 60_000;
/** Code this long before the start, in working days, means the start was recorded late. */
const LATE_START_DAYS = 0.5;
/** A status is a place where work waits when at least this share of tickets were started from it. */
const COMMON_START_SHARE = 0.05;

const TICKET_KEY = /[A-Za-z][A-Za-z0-9_]*-\d+/g;

interface CheckInput {
  tickets: AnalyzedTicket[];
  mergeRequests: MergeRequest[];
  workflow: Workflow;
  interval: Interval;
  calculator: WorkingTimeCalculator;
  ticketUrl(key: string): string | null;
}

/** The oldest code of each ticket, found by the ticket key in merge request titles. */
function firstCodeByKey(mergeRequests: MergeRequest[]): Map<string, number> {
  const first = new Map<string, number>();
  for (const request of mergeRequests) {
    const at = request.firstCommitAt ?? request.createdAt;
    for (const [key] of request.title.matchAll(TICKET_KEY)) {
      const known = first.get(key.toUpperCase());
      first.set(key.toUpperCase(), known === undefined ? at : Math.min(known, at));
    }
  }
  return first;
}

/** The statuses tickets are usually started from, such as Ready or Backlog. */
function waitingStatuses(tickets: AnalyzedTicket[]): Set<string> {
  const starts = new Map<string, number>();
  let started = 0;
  for (const ticket of tickets) {
    const from = ticket.transitions.find((change) => change.at === ticket.startedAt)?.from.toLowerCase();
    if (from !== undefined) {
      starts.set(from, (starts.get(from) ?? 0) + 1);
      started += 1;
    }
  }
  return new Set([...starts].filter(([, count]) => count >= started * COMMON_START_SHARE).map(([status]) => status));
}

export function checkTickets(input: CheckInput): TicketCheck[] {
  const { tickets, workflow, interval, calculator } = input;
  const lower = (values: string[]) => new Set(values.map((value) => value.toLowerCase()));
  const active = lower(workflow.inProgressStatuses);
  const done = lower(workflow.doneStatuses);
  const firstCode = firstCodeByKey(input.mergeRequests);
  const common = waitingStatuses(tickets);
  const checks: TicketCheck[] = [];

  for (const ticket of tickets) {
    const at = ticket.completedAt ?? ticket.updatedAt;
    if (at < interval.start || at >= interval.end) {
      continue;
    }
    const found = (kind: TicketCheckKind, detail: string) => {
      const { key, summary, status } = ticket;
      checks.push({ kind, key, summary, status, detail, at, url: input.ticketUrl(key) });
    };
    const { startedAt, completedAt, transitions } = ticket;

    if (completedAt !== null && startedAt === null) {
      found('instant', 'Done without ever being in progress');
    } else if (completedAt !== null && startedAt !== null && completedAt - startedAt < INSTANT_MS) {
      found('instant', `Done ${Math.max(0, Math.round((completedAt - startedAt) / 60_000))} min after it was started`);
    }

    if (startedAt === null) {
      continue;
    }
    const code = firstCode.get(ticket.key.toUpperCase());
    if (code !== undefined && code < startedAt) {
      const days = calculator.workingDaysBetween(code, startedAt);
      if (days >= LATE_START_DAYS) {
        found('codeFirst', `Code is ${days.toFixed(1)} working days older than the start`);
      }
    }

    const before = new Set(
      transitions.filter((change) => change.at <= startedAt).map((change) => change.from.toLowerCase()),
    );
    const back = transitions.findLast((change) => {
      const to = change.to.toLowerCase();
      const waits = common.has(to) || before.has(to);
      return change.at > startedAt && waits && !active.has(to) && !done.has(to) && !done.has(change.from.toLowerCase());
    });
    if (back) {
      found('sentBack', `Moved back to ${back.to} after work had started`);
    }

    if (ticket.wasReopened) {
      found('reopened', 'Reopened after it was done');
    }
  }

  return checks.sort((a, b) => b.at - a.at);
}
