import { METRICS, type MetricId } from '../../../shared/metrics';
import type { MetricResult } from '../../../shared/types';
import { CategoryIcon } from '../../components/CategoryIcon';
import { formatValue } from '../../lib/format';
import { Change } from './Change';

export function KpiCard({
  metric,
  result,
  isUnfiltered,
  onSelect,
}: {
  metric: MetricId;
  result: MetricResult | undefined;
  /** A ticket type is chosen, but this metric cannot be narrowed by it. */
  isUnfiltered: boolean;
  onSelect: () => void;
}) {
  const { title, category } = METRICS[metric];
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-label={`${title} summary`}
      className="card flex cursor-pointer flex-col gap-1 px-4 py-3 text-left transition hover:border-accent/60"
    >
      <span className="flex items-center gap-1.5 text-xs text-muted">
        <CategoryIcon category={category} />
        <span className="leading-4">
          {title}
        </span>
      </span>
      <span className="text-2xl font-semibold tracking-tight" data-testid={`kpi-${metric}`}>
        {result?.status === 'ok' ? formatValue(result.headline, result.unit) : '–'}
      </span>
      <span className="truncate text-[11px]">
        {result?.status === 'ok' ? <Change result={result} /> : <span className="text-muted">Not available</span>}
      </span>
      {isUnfiltered && <span className="text-[11px] text-warning">All ticket types</span>}
    </button>
  );
}
