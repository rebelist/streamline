import type { Ticket } from './entities';

/** Which status names mean "being worked on" and "finished". */
export interface Workflow {
  inProgressStatuses: string[];
  doneStatuses: string[];
}

export interface Interval {
  start: number;
  /** Exclusive. */
  end: number;
}

export interface AnalyzedTicket extends Ticket {
  /** The first time work began. Time parked afterwards counts too, as it does for whoever is waiting. */
  startedAt: number | null;
  /** Set only while the ticket is in a done status. */
  completedAt: number | null;
  isInProgress: boolean;
  /** Moved out of a done status at some point, so something had to be done again. */
  wasReopened: boolean;
  /** Stretches of time spent in progress. An open stretch ends at `Infinity`. */
  activeIntervals: Interval[];
}

export function analyzeTicket(ticket: Ticket, workflow: Workflow): AnalyzedTicket {
  const lower = (values: string[]) => new Set(values.map((value) => value.toLowerCase()));
  const activeNames = lower(workflow.inProgressStatuses);
  const doneNames = lower(workflow.doneStatuses);
  const isActive = (status: string) => activeNames.has(status.toLowerCase());
  const isDone = (status: string) => doneNames.has(status.toLowerCase());

  const transitions = [...ticket.transitions].sort((a, b) => a.at - b.at);
  const initialStatus = transitions[0]?.from ?? ticket.status;

  const activeIntervals: Interval[] = [];
  let activeSince: number | null = isActive(initialStatus) ? ticket.createdAt : null;
  let startedAt = activeSince;

  for (const change of transitions) {
    if (isActive(change.to) && activeSince === null) {
      activeSince = change.at;
      startedAt ??= change.at;
    } else if (!isActive(change.to) && activeSince !== null) {
      activeIntervals.push({ start: activeSince, end: change.at });
      activeSince = null;
    }
  }
  if (activeSince !== null) {
    activeIntervals.push({ start: activeSince, end: Infinity });
  }

  return {
    ...ticket,
    transitions,
    startedAt,
    completedAt: isDone(ticket.status) ? findCompletion() : null,
    isInProgress: isActive(ticket.status),
    wasReopened: transitions.some((change) => isDone(change.from) && !isDone(change.to)),
    activeIntervals,
  };

  /** The last move into done, so that a reopened ticket counts when it was finally finished. */
  function findCompletion(): number | null {
    const latest = transitions.findLast((change) => isDone(change.to) && !isDone(change.from));
    if (latest) {
      return latest.at;
    }
    // A ticket created directly in a done status has no transition to read.
    return isDone(initialStatus) ? ticket.createdAt : null;
  }
}
