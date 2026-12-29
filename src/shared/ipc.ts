import type { SourceName } from './metrics';
import type {
  ConnectionInput,
  DashboardState,
  DateRangeQuery,
  GeneralSettings,
  MetricsQuery,
  Team,
  TeamInput,
} from './schemas';
import type {
  ActionResult,
  AppState,
  ConnectionView,
  MetricResult,
  SettingsView,
  SprintDetail,
  SprintSummary,
  SyncProgress,
  SyncReport,
  TicketCheck,
} from './types';

/** Everything the renderer may ask the main process to do. */
export interface StreamlineRequests {
  getState(): Promise<AppState>;
  getSettings(): Promise<SettingsView>;
  saveGeneralSettings(settings: GeneralSettings): Promise<void>;
  saveConnection(input: ConnectionInput): Promise<ConnectionView>;
  removeConnection(source: SourceName): Promise<void>;
  testConnection(input: ConnectionInput): Promise<ActionResult>;
  saveTeam(input: TeamInput): Promise<Team>;
  deleteTeam(teamId: number): Promise<void>;
  queryMetrics(query: MetricsQuery): Promise<MetricResult[]>;
  checkTickets(query: DateRangeQuery): Promise<TicketCheck[]>;
  listSprints(teamId: number): Promise<SprintSummary[]>;
  getSprint(teamId: number, sprintId: number): Promise<SprintDetail>;
  getDashboard(teamId: number): Promise<DashboardState>;
  saveDashboard(teamId: number, state: DashboardState): Promise<void>;
  sync(teamId?: number): Promise<SyncReport>;
  setDemoMode(enabled: boolean): Promise<void>;
  resetData(includeSettings: boolean): Promise<void>;
  openExternal(url: string): Promise<void>;
}

export interface StreamlineApi extends StreamlineRequests {
  onSyncProgress(listener: (progress: SyncProgress) => void): () => void;
  /** Fires when data changed outside a request made by this window, such as a scheduled sync. */
  onDataChanged(listener: () => void): () => void;
}

export const REQUEST_NAMES = [
  'getState',
  'getSettings',
  'saveGeneralSettings',
  'saveConnection',
  'removeConnection',
  'testConnection',
  'saveTeam',
  'deleteTeam',
  'queryMetrics',
  'checkTickets',
  'listSprints',
  'getSprint',
  'getDashboard',
  'saveDashboard',
  'sync',
  'setDemoMode',
  'resetData',
  'openExternal',
] as const satisfies readonly (keyof StreamlineRequests)[];

export type RequestName = (typeof REQUEST_NAMES)[number];

export const channelFor = (name: RequestName): string => `streamline:${name}`;
export const SYNC_PROGRESS_CHANNEL = 'streamline:sync-progress';
export const DATA_CHANGED_CHANNEL = 'streamline:data-changed';

export type IpcResponse<T> = { ok: true; data: T } | { ok: false; error: string };
