import 'react-grid-layout/css/styles.css';
import 'react-resizable/css/styles.css';
import { useState } from 'react';
import GridLayout, { useContainerWidth } from 'react-grid-layout';
import { followsTicketType, type MetricId } from '../../../shared/metrics';
import type { DashboardState, Team } from '../../../shared/schemas';
import { useApp } from '../../app/context';
import { CategoryIcon } from '../../components/CategoryIcon';
import { Icon } from '../../components/icons';
import { RangeControls } from '../../components/RangeControls';
import { chosenType, TicketTypeSelect } from '../../components/TicketTypeSelect';
import { Button, EmptyState, Notice } from '../../components/ui';
import { resolveRange, today } from '../../lib/date-range';
import { errorMessage, useRequest } from '../../lib/useRequest';
import { DrillDrawer } from './DrillDrawer';
import { KpiCard } from './KpiCard';
import { applyLayout, GRID_COLUMNS, inReadingOrder, MIN_SIZE, toggleWidget } from './layout';
import { MetricPage } from '../metrics/MetricPage';
import { MetricWidget } from './MetricWidget';
import { TicketCheckDrawer } from './TicketCheckDrawer';
import { WidgetPicker } from './WidgetPicker';

export function DashboardPage({ team }: { team: Team }) {
  const saved = useRequest(() => window.streamline.getDashboard(team.id), `dashboard:${team.id}`);
  if (saved.error) {
    return <Notice tone="error">{saved.error}</Notice>;
  }
  return saved.data ? <Dashboard team={team} initial={saved.data} /> : null;
}

function Dashboard({ team, initial }: { team: Team; initial: DashboardState }) {
  const { state, dataVersion } = useApp();
  const [dashboard, setDashboard] = useState(initial);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isPicking, setPicking] = useState(false);
  const [drill, setDrill] = useState<{ metric: MetricId; bucket: number | null } | null>(null);
  const [opened, setOpened] = useState<MetricId | null>(null);
  const [isChecking, setChecking] = useState(false);
  const { width, containerRef, mounted } = useContainerWidth();

  const { from, to } = resolveRange(dashboard.range, today(state.timeZone));
  const metrics = dashboard.widgets.map((widget) => widget.metric);
  const ticketType = chosenType(team, dashboard.ticketType);
  const query = { teamId: team.id, from, to, granularity: dashboard.granularity, metrics, ticketType };
  const isUnfiltered = (metric: MetricId) => ticketType !== null && !followsTicketType(metric);
  const results = useRequest(
    () => window.streamline.queryMetrics(query),
    `metrics:${dataVersion}:${JSON.stringify({ ...query, metrics: [...metrics].sort() })}`,
  );
  const resultFor = (metric: MetricId) => results.data?.find((result) => result.id === metric);

  const save = (next: DashboardState) => {
    setDashboard(next);
    window.streamline
      .saveDashboard(team.id, next)
      .then(() => setSaveError(null))
      .catch((error: unknown) => setSaveError(errorMessage(error)));
  };
  const toggle = (metric: MetricId) => save({ ...dashboard, widgets: toggleWidget(dashboard.widgets, metric) });

  const drilled = drill ? resultFor(drill.metric) : undefined;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-4">
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
          <ul className="flex gap-3 text-xs text-muted" aria-label="Metric colors">
            {(['Flow', 'Engineering'] as const).map((category) => (
              <li key={category} className="flex items-center gap-1">
                <CategoryIcon category={category} />
                {category}
              </li>
            ))}
          </ul>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <RangeControls
          range={dashboard.range}
          from={from}
          to={to}
          granularity={dashboard.granularity}
          onRange={(range) => save({ ...dashboard, range })}
          onGranularity={(granularity) => save({ ...dashboard, granularity })}
        />
        <TicketTypeSelect team={team} value={ticketType} onChange={(type) => save({ ...dashboard, ticketType: type })} />
        <div className="ml-auto flex gap-3">
          <Button onClick={() => setChecking(true)}>
            <Icon name="alert" /> Check tickets
          </Button>
          <Button onClick={() => setPicking(true)}>
            <Icon name="sliders" /> Choose metrics
          </Button>
        </div>
      </div>

      {results.error && <Notice tone="error">{results.error}</Notice>}
      {saveError && <Notice tone="error">The dashboard could not be saved: {saveError}</Notice>}

      {dashboard.widgets.length === 0 ? (
        <div className="card h-64">
          <EmptyState title="Your dashboard is empty">Use Choose metrics to add what you want to follow.</EmptyState>
        </div>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-3">
          {inReadingOrder(dashboard.widgets).map(({ metric }) => (
            <KpiCard
              key={metric}
              metric={metric}
              result={resultFor(metric)}
              isUnfiltered={isUnfiltered(metric)}
              onSelect={() => setDrill({ metric, bucket: null })}
            />
          ))}
        </div>
      )}

      <div ref={containerRef} className="-mx-2">
        {mounted && (
          <GridLayout
            width={width}
            layout={dashboard.widgets.map(({ metric, ...position }) => ({ i: metric, ...position, ...MIN_SIZE }))}
            gridConfig={{ cols: GRID_COLUMNS, rowHeight: 30, margin: [12, 12], containerPadding: [8, 0] }}
            dragConfig={{ enabled: true, handle: '.widget-handle', cancel: '.widget-actions' }}
            onLayoutChange={(layout) => {
              const widgets = applyLayout(dashboard.widgets, layout);
              if (widgets) {
                save({ ...dashboard, widgets });
              }
            }}
          >
            {dashboard.widgets.map(({ metric }) => (
              <div key={metric}>
                <MetricWidget
                  metric={metric}
                  result={resultFor(metric)}
                  isUnfiltered={isUnfiltered(metric)}
                  onDrill={(bucket) => setDrill({ metric, bucket })}
                  onExpand={() => setOpened(metric)}
                  onRemove={() => toggle(metric)}
                />
              </div>
            ))}
          </GridLayout>
        )}
      </div>

      {opened && (
        <MetricPage
          team={team}
          metric={opened}
          initial={{ range: dashboard.range, granularity: dashboard.granularity, ticketType }}
          onOpen={setOpened}
          onClose={() => setOpened(null)}
        />
      )}
      {isChecking && <TicketCheckDrawer team={team} from={from} to={to} ticketType={ticketType} onClose={() => setChecking(false)} />}
      {isPicking && <WidgetPicker selected={metrics} onToggle={toggle} onClose={() => setPicking(false)} />}
      {drill && drilled?.status === 'ok' && (
        <DrillDrawer result={drilled} bucket={drill.bucket} onClose={() => setDrill(null)} />
      )}
    </div>
  );
}
