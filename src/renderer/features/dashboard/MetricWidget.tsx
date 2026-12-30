import { METRICS, type MetricId } from '../../../shared/metrics';
import type { MetricResult } from '../../../shared/types';
import { CATEGORIES } from '../../components/category';
import { CategoryIcon } from '../../components/CategoryIcon';
import { Chart } from '../../components/Chart';
import { Icon } from '../../components/icons';
import { Button, EmptyState, InfoTip } from '../../components/ui';
import { formatValue } from '../../lib/format';

interface MetricWidgetProps {
  metric: MetricId;
  result: MetricResult | undefined;
  /** A ticket type is chosen, but this metric cannot be narrowed by it. */
  isUnfiltered: boolean;
  /** `bucket` is null for "everything in the selected period". */
  onDrill: (bucket: number | null) => void;
  onExpand: () => void;
  onRemove: () => void;
}

export function MetricWidget({ metric, result, isUnfiltered, onDrill, onExpand, onRemove }: MetricWidgetProps) {
  const { title, summary, axis, description, category } = METRICS[metric];
  // Zero is a real result for a percentage, such as no release having failed.
  const hasData =
    result?.status === 'ok' &&
    result.chart.series.some((series) =>
      series.values.some((value) => value !== null && (value !== 0 || result.chart.unit === 'percent')),
    );

  const body = () => {
    if (!result) {
      return <EmptyState title="Loading…" />;
    }
    if (result.status === 'unavailable') {
      return <EmptyState title="No data yet">{result.message}</EmptyState>;
    }
    if (!hasData) {
      return <EmptyState title="Nothing in this period">Try a longer date range.</EmptyState>;
    }
    return (
      <Chart
        chart={result.chart}
        axis={axis}
        colors={CATEGORIES[category].chartColors}
        label={`${title} chart`}
        onSelect={onDrill}
      />
    );
  };

  return (
    <section className="card group flex h-full flex-col px-4 pt-3 pb-3" aria-label={title}>
      <header className="widget-handle flex cursor-grab items-center gap-2 active:cursor-grabbing">
        <Icon name="grip" size={14} className="shrink-0 text-muted/60" />
        <CategoryIcon category={category} size={16} />
        <h3 className="line-clamp-2 text-sm leading-4 font-semibold">{title}</h3>
        <InfoTip label={`How ${title} is calculated`}>{description}</InfoTip>
        <div className="widget-actions ml-auto flex shrink-0 gap-0.5">
          <Button variant="ghost" className="!px-2 !py-1 !text-[11px]" aria-label={`Expand ${title}`} onClick={onExpand}>
            <Icon name="expand" size={13} /> Expand
          </Button>
          {result?.status === 'ok' && result.records.length > 0 && (
            <Button variant="ghost" className="!px-2 !py-1 !text-[11px]" onClick={() => onDrill(null)}>
              <Icon name="list" size={13} /> Details
            </Button>
          )}
          <Button
            variant="ghost"
            className="!px-1.5 !py-1 hover:!bg-danger/10 hover:!text-danger"
            aria-label={`Remove ${title}`}
            onClick={onRemove}
          >
            <Icon name="close" size={13} />
          </Button>
        </div>
      </header>
      <p className="mt-1 text-xs leading-4 text-muted">
        {summary}
        {isUnfiltered && <span className="text-warning"> Not filtered by ticket type.</span>}
      </p>
      {result?.status === 'ok' && (
        <dl className="mt-1 flex gap-4 text-[11px] text-muted">
          {result.secondary.map((item) => (
            <div key={item.label} className="flex gap-1">
              <dt>{item.label}</dt>
              <dd className="font-semibold text-ink">{formatValue(item.value, item.unit)}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="mt-2 min-h-0 flex-1">{body()}</div>
    </section>
  );
}
