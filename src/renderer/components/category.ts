import type { MetricCategory } from '../../shared/metrics';
import type { IconName } from './icons';

/** Grey for whatever a chart compares against. */
export const NEUTRAL = '#c9c9ce';

/**
 * One color and icon per metric group, used wherever a metric appears. The hex values match the
 * theme colors in styles.css; charts are drawn on a canvas, which cannot read CSS variables.
 */
export const CATEGORIES: Record<
  MetricCategory,
  { icon: IconName; textClass: string; chartColors: readonly [string, string] }
> = {
  Flow: { icon: 'flow', textClass: 'text-flow', chartColors: ['#86efac', NEUTRAL] },
  Engineering: { icon: 'code', textClass: 'text-engineering', chartColors: ['#fdba74', NEUTRAL] },
};
