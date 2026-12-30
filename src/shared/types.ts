import type { MetricId, SourceName, Unit } from './metrics';
import type { GeneralSettings, Team } from './schemas';

export type ChartKind = 'line' | 'area' | 'bar' | 'ranking';

export interface ChartData {
  kind: ChartKind;
  unit: Unit;
  categories: string[];
  series: { name: string; values: (number | null)[] }[];
  /** A line to compare the values with. */
  reference?: { label: string; value: number };
}

/** One ticket, merge request, deployment or incident behind a number on a chart. */
export interface DrillRecord {
  /** Index into the chart categories, or -1 when the record is not on the chart. */
  bucket: number;
  /** Index into the chart series, when a record belongs to only one of them. */
  series?: number;
  key: string;
  title: string;
  value: number | null;
  unit: Unit | null;
  at: number;
  url: string | null;
  tag?: string;
}

export interface SecondaryValue {
  label: string;
  value: number | null;
  unit: Unit;
}

export interface MetricData {
  unit: Unit;
  headline: number | null;
  /** The headline for the period of equal length just before the selected one. */
  previous: number | null;
  secondary: SecondaryValue[];
  chart: ChartData;
  records: DrillRecord[];
}

export type MetricResult = { id: MetricId } & (
  | ({ status: 'ok' } & MetricData)
  | { status: 'unavailable'; message: string }
);

export type TicketCheckKind = 'instant' | 'codeFirst' | 'sentBack' | 'reopened';

/** A ticket whose history is worth a look, because it can distort the numbers. */
export interface TicketCheck {
  kind: TicketCheckKind;
  key: string;
  summary: string;
  status: string;
  /** What was noticed, in words. */
  detail: string;
  /** When it was finished, or last changed. */
  at: number;
  url: string | null;
}

export interface SprintTotals {
  count: number;
  points: number;
}

export interface SprintSummary {
  id: number;
  name: string;
  goal: string;
  state: 'active' | 'closed' | 'future';
  startedAt: number | null;
  endsAt: number | null;
  completedAt: number | null;
  committed: SprintTotals;
  completed: SprintTotals;
  carryOver: SprintTotals;
  added: SprintTotals;
  velocity: number;
  /** Share of committed tickets that were completed, 0 to 100. */
  predictability: number | null;
  medianCycleTime: number | null;
}

export interface SprintTicketRow {
  key: string;
  summary: string;
  type: string;
  status: string;
  storyPoints: number | null;
  cycleTime: number | null;
  committed: boolean;
  completed: boolean;
  url: string | null;
}

export interface SprintDetail extends SprintSummary {
  tickets: SprintTicketRow[];
}

export interface ConnectionView {
  source: SourceName;
  baseUrl: string;
  hasToken: boolean;
}

export interface SettingsView {
  general: GeneralSettings;
  connections: ConnectionView[];
  teams: Team[];
}

export interface SourceSyncResult {
  teamId: number;
  teamName: string;
  source: SourceName;
  status: 'ok' | 'skipped' | 'error';
  message: string;
  records: number;
}

export interface SyncReport {
  startedAt: number;
  finishedAt: number;
  results: SourceSyncResult[];
}

export interface SyncProgress {
  teamName: string;
  source: SourceName;
  message: string;
}

export interface AppState {
  version: string;
  demoMode: boolean;
  encryptionAvailable: boolean;
  teams: Team[];
  connections: ConnectionView[];
  syncing: boolean;
  lastSyncAt: number | null;
  lastReport: SyncReport | null;
  timeZone: string;
}

export interface ActionResult {
  ok: boolean;
  message: string;
}
