import type { Team, TeamConfig, DashboardState, GeneralSettings } from '../shared/schemas';
import type { SourceName } from '../shared/metrics';
import type { SyncReport } from '../shared/types';
import type { Deployment, Incident, MergeRequest, Sprint, SprintMember, Ticket } from './entities';

export interface TeamRepository {
  list(): Team[];
  find(id: number): Team | null;
  insert(config: TeamConfig): Team;
  update(id: number, config: TeamConfig): Team;
  delete(id: number): void;
}

export interface WorkItemRepository {
  upsertTickets(teamId: number, tickets: Ticket[]): void;
  listTickets(teamId: number): Ticket[];
  listTicketKeys(teamId: number): string[];
  deleteTickets(teamId: number, keys: string[]): void;
  upsertSprints(teamId: number, sprints: Sprint[]): void;
  listSprints(teamId: number): Sprint[];
  replaceSprintMembers(teamId: number, sprintId: number, ticketKeys: string[]): void;
  listSprintMembers(teamId: number): SprintMember[];
  /** Closed sprints whose members are already stored and never need to be fetched again. */
  finalizedSprintIds(teamId: number): Set<number>;
  markSprintFinalized(teamId: number, sprintId: number): void;
}

export interface DeliveryRepository {
  upsertDeployments(teamId: number, deployments: Deployment[]): void;
  listDeployments(teamId: number): Deployment[];
  upsertMergeRequests(teamId: number, mergeRequests: MergeRequest[]): void;
  listMergeRequests(teamId: number): MergeRequest[];
  findMergeRequest(teamId: number, projectId: string, iid: number): MergeRequest | null;
  upsertIncidents(teamId: number, incidents: Incident[]): void;
  listIncidents(teamId: number): Incident[];
}

/** How far a resource has been synchronised. */
export interface SyncState {
  /** When the last successful sync started. */
  syncedUntil: number;
  /** The oldest moment that history has been loaded from. */
  historyFrom: number;
}

export interface SyncStateRepository {
  find(teamId: number, resource: string): SyncState | null;
  save(teamId: number, resource: string, state: SyncState): void;
}

export interface SettingsRepository {
  getGeneral(): GeneralSettings | null;
  saveGeneral(settings: GeneralSettings): void;
  getBaseUrl(source: SourceName): string | null;
  saveBaseUrl(source: SourceName, baseUrl: string): void;
  getLastBaseUrl(source: SourceName): string | null;
  deleteBaseUrl(source: SourceName): void;
  getDashboard(teamId: number): DashboardState | null;
  saveDashboard(teamId: number, state: DashboardState): void;
  getLastReport(): SyncReport | null;
  saveLastReport(report: SyncReport): void;
}

export interface DataMaintenance {
  /** Removes what was synced from one source, for one team or for all of them. */
  clearSource(source: SourceName, teamId?: number): void;
  clearDeployments(teamId: number): void;
  clearMergeRequests(teamId: number): void;
  /** Removes what was synced from GitLab projects a team no longer has. */
  removeProjects(teamId: number, projectIds: string[]): void;
  /** Removes all synced data and keeps settings, teams and tokens. */
  clearSyncedData(): void;
  /** Removes everything, including settings and tokens. */
  clearAll(): void;
}
