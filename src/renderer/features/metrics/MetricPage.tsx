import { type ReactNode, useEffect, useRef, useState } from 'react';
import { followsTicketType, type MetricId, METRICS } from '../../../shared/metrics';
import type { DateRange, Granularity, Team } from '../../../shared/schemas';
import { useApp } from '../../app/context';
import { CATEGORIES } from '../../components/category';
import { CategoryIcon } from '../../components/CategoryIcon';
import { Chart } from '../../components/Chart';
import { Icon } from '../../components/icons';
import { RangeControls } from '../../components/RangeControls';
import { TicketTypeSelect } from '../../components/TicketTypeSelect';
import { Button, EmptyState, Notice } from '../../components/ui';
import { resolveRange, today } from '../../lib/date-range';
import { formatValue } from '../../lib/format';
import { useRequest } from '../../lib/useRequest';
import { Change } from '../dashboard/Change';
import { DrillDrawer } from '../dashboard/DrillDrawer';
import { GUIDES } from './guide';

function Topic({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card selectable flex flex-col gap-2 p-5" aria-label={title}>
      <h2 className="text-[15px] font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Points({ items }: { items: string[] }) {
  return (
    <ul className="flex list-disc flex-col gap-1.5 pl-4 leading-5">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

interface MetricPageProps {
  team: Team;
  metric: MetricId;
  /** The view to start from. Changes made here are not saved to the dashboard. */
  initial: { range: DateRange; granularity: Granularity; ticketType: string | null };
  onOpen: (metric: MetricId) => void;
  onClose: () => void;
}

/** One metric on its own page: a large chart and how to read it. Covers the dashboard without changing it. */
export function MetricPage({ team, metric, initial, onOpen, onClose }: MetricPageProps) {
  const { state, dataVersion } = useApp();
  const [range, setRange] = useState(initial.range);
  const [granularity, setGranularity] = useState(initial.granularity);
  const [ticketType, setTicketType] = useState(initial.ticketType);
  const [drill, setDrill] = useState<{ bucket: number | null } | null>(null);
  const page = useRef<HTMLDivElement>(null);

  const { from, to } = resolveRange(range, today(state.timeZone));
  const query = { teamId: team.id, from, to, granularity, metrics: [metric], ticketType };
  const results = useRequest(
    () => window.streamline.queryMetrics(query),
    `metric:${dataVersion}:${JSON.stringify(query)}`,
  );
  const result = results.data?.find((candidate) => candidate.id === metric);

  const { title, summary, axis, description, category } = METRICS[metric];
  const guide = GUIDES[metric];

  useEffect(() => {
    page.current?.scrollTo({ top: 0 });
  }, [metric]);

  const isDrilling = drill !== null;
  useEffect(() => {
    // While the details are open, Escape closes those and leaves the page.
    const listener = (event: KeyboardEvent) => event.key === 'Escape' && !isDrilling && onClose();
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, [isDrilling, onClose]);

  return (
    <div ref={page} role="dialog" aria-label={`${title} page`} className="backdrop covers-window fixed inset-0 z-40 overflow-auto bg-bg">
      <header className="window-drag sticky top-0 z-10 flex border-b border-line bg-bg px-6 pt-10 pb-3">
        <Button onClick={onClose}>
          <Icon name="back" /> Back to dashboard
        </Button>
      </header>

      <div className="mx-auto flex max-w-5xl flex-col gap-4 px-6 py-6">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <CategoryIcon category={category} size={22} /> {title}
          </h1>
          <p className="mt-1 text-sm text-muted">{summary}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="mr-auto text-muted">{team.name}</span>
          <RangeControls
            range={range}
            from={from}
            to={to}
            granularity={granularity}
            onRange={setRange}
            onGranularity={setGranularity}
          />
          {followsTicketType(metric) && <TicketTypeSelect team={team} value={ticketType} onChange={setTicketType} />}
        </div>

        {results.error && <Notice tone="error">{results.error}</Notice>}

        <section className="card flex flex-col gap-3 p-5" aria-label="Chart">
          {result?.status === 'ok' && (
            <div className="flex flex-wrap items-end gap-x-8 gap-y-2">
              <div>
                <div className="text-3xl font-semibold tracking-tight">{formatValue(result.headline, result.unit)}</div>
                <div className="text-[11px]">
                  <Change result={result} />
                </div>
              </div>
              <dl className="flex gap-6 text-xs text-muted">
                {result.secondary.map((item) => (
                  <div key={item.label}>
                    <dt>{item.label}</dt>
                    <dd className="text-base font-semibold text-ink">{formatValue(item.value, item.unit)}</dd>
                  </div>
                ))}
              </dl>
              {result.records.length > 0 && (
                <Button className="ml-auto" onClick={() => setDrill({ bucket: null })}>
                  <Icon name="list" /> Details
                </Button>
              )}
            </div>
          )}
          <div className="h-[380px]">
            {!result ? (
              <EmptyState title="Loading…" />
            ) : result.status === 'unavailable' ? (
              <EmptyState title="No data yet">{result.message}</EmptyState>
            ) : (
              <Chart
                chart={result.chart}
                axis={axis}
                colors={CATEGORIES[category].chartColors}
                label={`${title} large chart`}
                onSelect={(bucket) => setDrill({ bucket })}
              />
            )}
          </div>
        </section>

        <div className="grid grid-cols-2 gap-4">
          <Topic title="What it is">
            <p className="leading-5">{guide.what}</p>
          </Topic>
          <Topic title="The question it answers">
            <p className="text-base leading-6 font-semibold">{guide.question}</p>
          </Topic>
          <Topic title="How to use it">
            <Points items={guide.use} />
          </Topic>
          <Topic title="What it does not tell you">
            <Points items={guide.limits} />
          </Topic>
          <Topic title="How Streamline calculates it">
            <p className="leading-5">{description}</p>
          </Topic>
          <Topic title="Read it together with">
            <div className="flex flex-wrap gap-2">
              {guide.related.map((id) => (
                <Button key={id} onClick={() => onOpen(id)}>
                  <CategoryIcon category={METRICS[id].category} /> {METRICS[id].title}
                </Button>
              ))}
            </div>
          </Topic>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
          Learn more:
          {guide.sources.map((source) => (
            <Button key={source.url} variant="ghost" onClick={() => void window.streamline.openExternal(source.url)}>
              <Icon name="external" size={13} /> {source.label}
            </Button>
          ))}
        </div>
      </div>

      {drill && result?.status === 'ok' && (
        <DrillDrawer result={result} bucket={drill.bucket} onClose={() => setDrill(null)} />
      )}
    </div>
  );
}
