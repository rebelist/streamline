import type { DashboardState } from '../shared/schemas';

/** What a team sees before anyone has arranged their own dashboard. */
export function defaultDashboard(): DashboardState {
  return {
    range: { preset: '90d' },
    granularity: 'auto',
    widgets: [
      { metric: 'cycleTime', x: 0, y: 0, w: 8, h: 8 },
      { metric: 'throughput', x: 8, y: 0, w: 4, h: 8 },
      { metric: 'leadTime', x: 0, y: 8, w: 4, h: 8 },
      { metric: 'wip', x: 4, y: 8, w: 4, h: 8 },
      { metric: 'workItemAge', x: 8, y: 8, w: 4, h: 8 },
      { metric: 'deploymentFrequency', x: 0, y: 16, w: 4, h: 8 },
      { metric: 'changeFailureRate', x: 4, y: 16, w: 4, h: 8 },
      { metric: 'recoveryTime', x: 8, y: 16, w: 4, h: 8 },
      { metric: 'reviewTurnaround', x: 0, y: 24, w: 4, h: 8 },
      { metric: 'mergeRequestSize', x: 4, y: 24, w: 4, h: 8 },
      { metric: 'reworkRate', x: 8, y: 24, w: 4, h: 8 },
    ],
  };
}
