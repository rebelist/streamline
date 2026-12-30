import type { ChartData, SprintSummary } from '../../../shared/types';

const SPRINTS_SHOWN = 12;

/** Committed against completed for the latest sprints, oldest first. Uses points when the team estimates. */
export function velocityChart(sprints: SprintSummary[]): ChartData {
  const recent = sprints.slice(0, SPRINTS_SHOWN).reverse();
  const usesPoints = recent.some((sprint) => sprint.velocity > 0);
  const measure = usesPoints ? 'points' : 'count';

  return {
    kind: 'bar',
    unit: 'count',
    categories: recent.map((sprint) => sprint.name),
    series: [
      { name: usesPoints ? 'Committed points' : 'Committed', values: recent.map((s) => s.committed[measure]) },
      { name: usesPoints ? 'Completed points' : 'Completed', values: recent.map((s) => s.completed[measure]) },
    ],
  };
}
