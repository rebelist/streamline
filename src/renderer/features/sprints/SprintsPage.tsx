import { useState } from 'react';
import type { Team } from '../../../shared/schemas';
import type { SprintSummary } from '../../../shared/types';
import { useApp } from '../../app/context';
import { CATEGORIES, NEUTRAL } from '../../components/category';
import { Chart } from '../../components/Chart';
import { Icon } from '../../components/icons';
import { EmptyState, Notice } from '../../components/ui';
import { formatDate, formatValue } from '../../lib/format';
import { useRequest } from '../../lib/useRequest';
import { SprintDetailView } from './SprintDetailView';
import { velocityChart } from './sprint-chart';

/** Velocity is a flow measure: what was completed is in the flow color, the commitment in grey. */
const VELOCITY_COLORS = [NEUTRAL, CATEGORIES.Flow.chartColors[0]];

export function SprintsPage({ team }: { team: Team }) {
  const { state, dataVersion } = useApp();
  const list = useRequest(() => window.streamline.listSprints(team.id), `sprints:${team.id}:${dataVersion}`);
  const [search, setSearch] = useState('');
  const [chosenId, setChosenId] = useState<number | null>(null);

  if (list.error) {
    return <Notice tone="error">{list.error}</Notice>;
  }
  if (!list.data) {
    return null;
  }
  const sprints: SprintSummary[] = list.data;
  const newest = sprints[0];
  if (!newest) {
    return (
      <div className="card h-72">
        <EmptyState title="No sprints yet">
          Set the board ID for this team in Settings, then run a sync. Sprints where the team had no tickets are left out.
        </EmptyState>
      </div>
    );
  }

  const needle = search.trim().toLowerCase();
  const matches = sprints.filter((sprint) => `${sprint.name} ${sprint.goal}`.toLowerCase().includes(needle));
  const selected = sprints.find((sprint) => sprint.id === chosenId) ?? newest;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">Sprints</h1>
      <section className="card px-4 py-3" aria-label="Velocity">
        <h2 className="mb-1 text-sm font-semibold">Velocity</h2>
        <div className="h-48">
          <Chart
            chart={velocityChart(sprints)}
            colors={VELOCITY_COLORS}
            label="Velocity chart"
            onSelect={(index) => {
              const recent = sprints.slice(0, 12).reverse();
              setChosenId(recent[index]?.id ?? null);
            }}
          />
        </div>
      </section>

      <div className="grid grid-cols-[260px_minmax(0,1fr)] items-start gap-4">
        <aside className="card flex max-h-[680px] flex-col gap-2 p-3">
          <div className="relative">
            <Icon name="search" className="absolute top-2.5 left-3 text-muted" />
            <input
              className="field !pl-9"
              aria-label="Search sprints"
              placeholder="Search sprints"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <ul className="min-h-0 overflow-auto">
            {matches.map((sprint) => (
              <li key={sprint.id}>
                <button
                  type="button"
                  aria-current={sprint.id === selected.id}
                  onClick={() => setChosenId(sprint.id)}
                  className={`w-full cursor-pointer rounded-xl px-3 py-2 text-left ${
                    sprint.id === selected.id ? 'bg-accent/25' : 'hover:bg-surface-2'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-semibold">{sprint.name}</span>
                    {sprint.state === 'active' && <span className="size-2 shrink-0 rounded-full bg-success" title="Active" />}
                  </div>
                  <div className="flex justify-between text-[11px] text-muted">
                    <span>{formatDate(sprint.startedAt, state.timeZone)}</span>
                    <span>{formatValue(sprint.predictability, 'percent')}</span>
                  </div>
                </button>
              </li>
            ))}
          </ul>
          {matches.length === 0 && <div className="py-3 text-center text-muted">No sprint matches.</div>}
        </aside>
        <Detail teamId={team.id} sprintId={selected.id} />
      </div>
    </div>
  );
}

function Detail({ teamId, sprintId }: { teamId: number; sprintId: number }) {
  const { dataVersion } = useApp();
  const detail = useRequest(
    () => window.streamline.getSprint(teamId, sprintId),
    `sprint:${teamId}:${sprintId}:${dataVersion}`,
  );
  if (detail.error) {
    return <Notice tone="error">{detail.error}</Notice>;
  }
  return detail.data ? <SprintDetailView key={detail.data.id} sprint={detail.data} /> : null;
}
