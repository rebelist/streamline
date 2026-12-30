import type { Team } from '../../../shared/schemas';
import type { TicketCheck, TicketCheckKind } from '../../../shared/types';
import { useApp } from '../../app/context';
import { Icon } from '../../components/icons';
import { Drawer, EmptyState, Notice } from '../../components/ui';
import { formatDate } from '../../lib/format';
import { useRequest } from '../../lib/useRequest';

const GROUPS: Record<TicketCheckKind, { title: string; why: string }> = {
  instant: {
    title: 'Finished within minutes',
    why: 'The board was probably updated after the work was done, so these count as taking almost no time.',
  },
  codeFirst: {
    title: 'Code before the ticket was started',
    why: 'Work probably began before the ticket was moved, so its time looks shorter than it was.',
  },
  sentBack: {
    title: 'Sent back to waiting',
    why: 'The waiting time counts in Cycle Time. Worth asking what stopped the work.',
  },
  reopened: {
    title: 'Reopened after Done',
    why: 'These count from the first start to the last Done. Worth asking what was missed.',
  },
};

interface TicketCheckDrawerProps {
  team: Team;
  from: string;
  to: string;
  ticketType: string | null;
  onClose: () => void;
}

/** Tickets whose history can distort the numbers, to talk about rather than to correct silently. */
export function TicketCheckDrawer({ team, from, to, ticketType, onClose }: TicketCheckDrawerProps) {
  const { state, dataVersion } = useApp();
  const checks = useRequest(
    () => window.streamline.checkTickets({ teamId: team.id, from, to, ticketType }),
    `checks:${team.id}:${from}:${to}:${ticketType}:${dataVersion}`,
  );

  const content = (check: TicketCheck) => (
    <>
      <div className="flex items-center gap-2">
        <span className="font-semibold text-accent-soft">{check.key}</span>
        <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] text-muted">{check.status}</span>
        {check.url && <Icon name="external" size={12} className="text-muted" />}
        <span className="ml-auto text-[11px] text-muted">{formatDate(check.at, state.timeZone)}</span>
      </div>
      <div className="mt-0.5 truncate text-muted">{check.summary}</div>
      <div className="mt-0.5">{check.detail}</div>
    </>
  );

  return (
    <Drawer title="Tickets to check" onClose={onClose}>
      <p className="mb-4 text-muted">
        Tickets from the selected dates whose history can distort the numbers. Nothing is changed or left out; talk about
        them with the team.
      </p>
      {checks.error && <Notice tone="error">{checks.error}</Notice>}
      {checks.data?.length === 0 && <EmptyState title="Nothing to check">No unusual tickets in these dates.</EmptyState>}
      {(Object.keys(GROUPS) as TicketCheckKind[]).map((kind) => {
        const found = checks.data?.filter((check) => check.kind === kind) ?? [];
        if (found.length === 0) {
          return null;
        }
        return (
          <section key={kind} className="mb-6" aria-label={GROUPS[kind].title}>
            <h3 className="font-semibold">
              {GROUPS[kind].title} <span className="text-muted">({found.length})</span>
            </h3>
            <p className="mb-2 text-xs text-muted">{GROUPS[kind].why}</p>
            <ul className="flex flex-col gap-2">
              {found.map((check) => (
                <li key={check.key}>
                  {check.url ? (
                    <button
                      type="button"
                      className="w-full cursor-pointer rounded-xl border border-line px-3 py-2 text-left hover:border-accent"
                      onClick={() => void window.streamline.openExternal(check.url as string)}
                    >
                      {content(check)}
                    </button>
                  ) : (
                    <div className="rounded-xl border border-line px-3 py-2">{content(check)}</div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </Drawer>
  );
}
