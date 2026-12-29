import type { DataMaintenance, SettingsRepository, SyncState, SyncStateRepository } from '../../domain/repositories';
import type { SourceName } from '../../shared/metrics';
import {
  type DashboardState,
  dashboardStateSchema,
  type GeneralSettings,
  generalSettingsSchema,
} from '../../shared/schemas';
import type { SyncReport } from '../../shared/types';
import type { Db } from './database';

export class SqliteSettingsRepository implements SettingsRepository {
  constructor(private readonly db: Db) {}

  getGeneral(): GeneralSettings | null {
    const parsed = generalSettingsSchema.safeParse(this.read('general'));
    return parsed.success ? parsed.data : null;
  }

  saveGeneral(settings: GeneralSettings): void {
    this.write('general', settings);
  }

  getBaseUrl(source: SourceName): string | null {
    return (this.read(`baseUrl:${source}`) as string | null) ?? null;
  }

  /** The address that the stored data came from, also after the connection was removed. */
  getLastBaseUrl(source: SourceName): string | null {
    return this.getBaseUrl(source) ?? (this.read(`lastBaseUrl:${source}`) as string | null) ?? null;
  }

  deleteBaseUrl(source: SourceName): void {
    const current = this.getBaseUrl(source);
    if (current) {
      this.write(`lastBaseUrl:${source}`, current);
    }
    this.db.prepare('DELETE FROM settings WHERE key = ?').run(`baseUrl:${source}`);
  }

  saveBaseUrl(source: SourceName, baseUrl: string): void {
    this.write(`baseUrl:${source}`, baseUrl);
  }

  getDashboard(teamId: number): DashboardState | null {
    const parsed = dashboardStateSchema.safeParse(this.read(`dashboard:${teamId}`));
    return parsed.success ? parsed.data : null;
  }

  saveDashboard(teamId: number, state: DashboardState): void {
    this.write(`dashboard:${teamId}`, state);
  }

  getLastReport(): SyncReport | null {
    return (this.read('lastReport') as SyncReport | null) ?? null;
  }

  saveLastReport(report: SyncReport): void {
    this.write('lastReport', report);
  }

  private read(key: string): unknown {
    const row = this.db.prepare<[string], { value: string }>('SELECT value FROM settings WHERE key = ?').get(key);
    return row ? (JSON.parse(row.value) as unknown) : null;
  }

  private write(key: string, value: unknown): void {
    this.db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(key, JSON.stringify(value));
  }
}

export class SqliteSyncStateRepository implements SyncStateRepository {
  constructor(private readonly db: Db) {}

  find(teamId: number, resource: string): SyncState | null {
    const row = this.db
      .prepare<[number, string], SyncState>(
        `SELECT synced_until AS syncedUntil, history_from AS historyFrom
         FROM sync_state WHERE team_id = ? AND resource = ?`,
      )
      .get(teamId, resource);
    return row ?? null;
  }

  save(teamId: number, resource: string, state: SyncState): void {
    this.db
      .prepare('INSERT OR REPLACE INTO sync_state (team_id, resource, synced_until, history_from) VALUES (?, ?, ?, ?)')
      .run(teamId, resource, state.syncedUntil, state.historyFrom);
  }
}

const SOURCE_TABLES: Record<SourceName, string[]> = {
  jira: ['tickets', 'sprints'],
  gitlab: ['deployments', 'merge_requests'],
  pagerduty: ['incidents'],
};

export class SqliteDataMaintenance implements DataMaintenance {
  constructor(private readonly db: Db) {}

  clearSource(source: SourceName, teamId?: number): void {
    const scope = teamId === undefined ? '' : ' AND team_id = ?';
    const parameters = teamId === undefined ? [] : [teamId];
    this.db.transaction(() => {
      for (const table of SOURCE_TABLES[source]) {
        this.db.prepare(`DELETE FROM ${table} WHERE 1 = 1${scope}`).run(...parameters);
      }
      this.db.prepare(`DELETE FROM sync_state WHERE resource LIKE ?${scope}`).run(`${source}:%`, ...parameters);
    })();
  }

  clearDeployments(teamId: number): void {
    this.clearGitLabTable('deployments', teamId);
  }

  clearMergeRequests(teamId: number): void {
    this.clearGitLabTable('merge_requests', teamId);
  }

  removeProjects(teamId: number, projectIds: string[]): void {
    this.db.transaction(() => {
      for (const projectId of projectIds) {
        for (const table of ['deployments', 'merge_requests']) {
          this.db.prepare(`DELETE FROM ${table} WHERE team_id = ? AND project_id = ?`).run(teamId, projectId);
          this.db
            .prepare('DELETE FROM sync_state WHERE team_id = ? AND resource = ?')
            .run(teamId, `gitlab:${table}:${projectId}`);
        }
      }
    })();
  }

  private clearGitLabTable(table: 'deployments' | 'merge_requests', teamId: number): void {
    this.db.transaction(() => {
      this.db.prepare(`DELETE FROM ${table} WHERE team_id = ?`).run(teamId);
      this.db.prepare('DELETE FROM sync_state WHERE team_id = ? AND resource LIKE ?').run(teamId, `gitlab:${table}:%`);
    })();
  }

  clearSyncedData(): void {
    this.db.transaction(() => {
      (['jira', 'gitlab', 'pagerduty'] as const).forEach((source) => this.clearSource(source));
      this.db.prepare(`DELETE FROM settings WHERE key = 'lastReport'`).run();
    })();
  }

  clearAll(): void {
    this.db.transaction(() => {
      this.clearSyncedData();
      this.db.exec('DELETE FROM teams; DELETE FROM settings; DELETE FROM secrets;');
    })();
    // Rewrite the file so that deleted rows do not linger on disk.
    this.db.exec('VACUUM');
  }
}
