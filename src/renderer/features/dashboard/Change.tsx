import { METRICS } from '../../../shared/metrics';
import type { MetricResult } from '../../../shared/types';
import { changeSince, formatNumber, formatValue } from '../../lib/format';

/** How the headline moved against the period before, colored by whether that is an improvement. */
export function Change({ result }: { result: Extract<MetricResult, { status: 'ok' }> }) {
  const change = changeSince(result.headline, result.previous);
  if (change === null) {
    return <span className="text-muted">No earlier data</span>;
  }
  const { better } = METRICS[result.id];
  const isImprovement = better === 'lower' ? change < 0 : change > 0;
  const tone = change === 0 || better === 'neutral' ? 'text-muted' : isImprovement ? 'text-success' : 'text-danger';
  return (
    <span className={tone} title={`Previous period: ${formatValue(result.previous, result.unit)}`}>
      {change > 0 ? '▲' : change < 0 ? '▼' : '■'} {formatNumber(Math.abs(change))}%{' '}
      <span className="text-muted">vs previous</span>
    </span>
  );
}
