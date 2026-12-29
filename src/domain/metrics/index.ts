import type { MetricId } from '../../shared/metrics';
import type { MetricData } from '../../shared/types';
import type { MetricContext } from './context';
import {
  changeFailureRate,
  changeLeadTime,
  deploymentFrequency,
  escapedDefects,
  mergeRequestSize,
  recoveryTime,
  reviewTurnaround,
  reworkRate,
} from './engineering';
import { cycleTime, leadTime, throughput, timeInStatus, workInProgress, workItemAge } from './flow';

export type { MetricContext } from './context';

const CALCULATORS: Record<MetricId, (context: MetricContext) => MetricData> = {
  leadTime,
  cycleTime,
  throughput,
  wip: workInProgress,
  workItemAge,
  timeInStatus,
  changeLeadTime,
  deploymentFrequency,
  changeFailureRate,
  recoveryTime,
  escapedDefects,
  reworkRate,
  reviewTurnaround,
  mergeRequestSize,
};

export function calculateMetric(id: MetricId, context: MetricContext): MetricData {
  return CALCULATORS[id](context);
}
