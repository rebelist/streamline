import { useState } from 'react';
import type { SprintDetail, SprintTicketRow, SprintTotals } from '../../../shared/types';
import { useApp } from '../../app/context';
import { Segmented } from '../../components/ui';
import { formatDate, formatNumber, formatValue } from '../../lib/format';

type Filter = 'all' | 'committed' | 'added' | 'open';

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'committed', label: 'Committed' },
  { value: 'added', label: 'Added later' },
  { value: 'open', label: 'Not completed' },
];

const MATCHES: Record<Filter, (ticket: SprintTicketRow) => boolean> = {
  all: () => true,
  committed: (ticket) => ticket.committed,
  added: (ticket) => !ticket.committed,
  open: (ticket) => !ticket.completed,
};

const TONES = { plain: '', success: 'text-success', warning: 'text-warning' };

function Stat({
  label,
  value,
  detail,
  tone = 'plain',
}: {
  label: string;
  value: string;
  detail?: string;
  tone?: keyof typeof TONES;
}) {
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2.5" role="group" aria-label={label}>
      <div className="text-xs text-muted">{label}</div>
      <div className={`text-xl font-semibold ${TONES[tone]}`}>{value}</div>
      {detail && <div className="text-[11px] text-muted">{detail}</div>}
    </div>
  );
}

const totals = (value: SprintTotals) => `${formatNumber(value.points)} points`;

export function SprintDetailView({ sprint }: { sprint: SprintDetail }) {
  const { state } = useApp();
  const [filter, setFilter] = useState<Filter>('all');
  const tickets = sprint.tickets.filter(MATCHES[filter]);

  return (
    <section className="card flex flex-col gap-4 p-5" aria-label={sprint.name}>
      <header>
        <div className="flex items-center gap-3">
          <h2 className="text-xl font-semibold">{sprint.name}</h2>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium capitalize ${
              sprint.state === 'active' ? 'bg-success/15 text-success' : 'bg-surface-2 text-muted'
            }`}
          >
            {sprint.state}
          </span>
        </div>
        <div className="text-muted">
          {formatDate(sprint.startedAt, state.timeZone)} – {formatDate(sprint.completedAt ?? sprint.endsAt, state.timeZone)}
        </div>
        {sprint.goal && <p className="selectable mt-2">{sprint.goal}</p>}
      </header>

      <div className="grid grid-cols-[repeat(auto-fill,minmax(130px,1fr))] gap-2">
        <Stat label="Velocity" value={formatNumber(sprint.velocity)} detail="Points completed" />
        <Stat label="Committed" value={String(sprint.committed.count)} detail={totals(sprint.committed)} />
        <Stat label="Completed" value={String(sprint.completed.count)} detail={totals(sprint.completed)} tone="success" />
        <Stat
          label="Carried over"
          value={String(sprint.carryOver.count)}
          detail={totals(sprint.carryOver)}
          tone={sprint.carryOver.count > 0 ? 'warning' : 'plain'}
        />
        <Stat
          label="Added later"
          value={String(sprint.added.count)}
          detail={totals(sprint.added)}
          tone={sprint.added.count > 0 ? 'warning' : 'plain'}
        />
        <Stat label="Predictability" value={formatValue(sprint.predictability, 'percent')} detail="Committed work done" />
        <Stat label="Median cycle time" value={formatValue(sprint.medianCycleTime, 'workDays')} />
      </div>

      <Segmented label="Tickets to show" value={filter} options={FILTERS} onChange={setFilter} />

      <table className="w-full text-left">
        <thead className="text-xs text-muted">
          <tr>
            {['Ticket', 'Summary', 'Type', 'Status', 'Points', 'Cycle time'].map((heading) => (
              <th key={heading} className="border-b border-line px-2 py-2 font-medium">
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {tickets.map((ticket) => (
            <tr key={ticket.key} className="border-b border-line/60">
              <td className="px-2 py-2 whitespace-nowrap">
                {ticket.url ? (
                  <button
                    type="button"
                    className="cursor-pointer font-semibold text-accent-soft hover:underline"
                    onClick={() => void window.streamline.openExternal(ticket.url as string)}
                  >
                    {ticket.key}
                  </button>
                ) : (
                  <span className="font-semibold text-accent-soft">{ticket.key}</span>
                )}
                {!ticket.committed && <span className="ml-1.5 text-[10px] text-warning">added</span>}
              </td>
              <td className="selectable max-w-0 truncate px-2 py-2" title={ticket.summary}>
                {ticket.summary}
              </td>
              <td className="px-2 py-2 whitespace-nowrap text-muted">{ticket.type}</td>
              <td className={`px-2 py-2 whitespace-nowrap ${ticket.completed ? 'text-success' : ''}`}>{ticket.status}</td>
              <td className="px-2 py-2">{ticket.storyPoints ?? '–'}</td>
              <td className="px-2 py-2 whitespace-nowrap">{formatValue(ticket.cycleTime, 'workDays')}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {tickets.length === 0 && <div className="py-4 text-center text-muted">No tickets match.</div>}
    </section>
  );
}
