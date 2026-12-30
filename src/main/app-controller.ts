/* eslint-disable @typescript-eslint/require-await -- every request is asynchronous by contract */
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defaultDashboard } from '../application/dashboard';
import { loadGeneralSettings } from '../application/general-settings';
import { requireTeam } from '../application/workspace';
import type { StreamlineRequests } from '../shared/ipc';
import type { SyncProgress } from '../shared/types';
import { type Container, type ContainerOptions, createContainer } from './container';

export interface AppControllerOptions extends Omit<ContainerOptions, 'databasePath' | 'demo'> {
  dataDirectory: string;
  version: string;
  openExternal: (url: string) => Promise<void>;
  onSyncProgress: (progress: SyncProgress) => void;
}

/**
 * Answers the requests of the user interface. Real data and demo data live in separate database
 * files, so trying the demo never touches anything real.
 */
export class AppController implements StreamlineRequests {
  private container: Container;
  private demoMode: boolean;

  constructor(private readonly options: AppControllerOptions) {
    mkdirSync(options.dataDirectory, { recursive: true });
    this.demoMode = existsSync(this.demoMarker);
    this.container = this.open();
  }

  private get demoMarker() {
    return join(this.options.dataDirectory, 'demo-mode');
  }

  private get demoDatabase() {
    return join(this.options.dataDirectory, 'demo.sqlite');
  }

  private open(): Container {
    return createContainer({
      ...this.options,
      demo: this.demoMode,
      databasePath: this.demoMode ? this.demoDatabase : join(this.options.dataDirectory, 'streamline.sqlite'),
    });
  }

  private requireIdle(): void {
    if (this.container.sync.isSyncing) {
      throw new Error('A sync is running. Try again when it has finished.');
    }
  }

  private requireLiveData(): void {
    if (this.demoMode) {
      throw new Error('Leave demo mode to connect and sync real data.');
    }
  }

  async getState() {
    const { settings, settingsService, teams, sync, secrets } = this.container;
    const lastReport = settings.getLastReport();
    return {
      version: this.options.version,
      demoMode: this.demoMode,
      encryptionAvailable: secrets.isAvailable(),
      teams: teams.list(),
      connections: settingsService.connections(),
      syncing: sync.isSyncing,
      lastSyncAt: lastReport?.finishedAt ?? null,
      lastReport,
      timeZone: loadGeneralSettings(settings, this.options.systemTimeZone).timeZone,
    };
  }

  async getSettings() {
    return this.container.settingsService.view();
  }

  async saveGeneralSettings(settings: Parameters<StreamlineRequests['saveGeneralSettings']>[0]) {
    this.requireIdle();
    this.container.settingsService.saveGeneral(settings);
  }

  async saveConnection(input: Parameters<StreamlineRequests['saveConnection']>[0]) {
    this.requireIdle();
    this.requireLiveData();
    return this.container.settingsService.saveConnection(input);
  }

  async removeConnection(source: Parameters<StreamlineRequests['removeConnection']>[0]) {
    this.requireIdle();
    this.container.settingsService.removeConnection(source);
  }

  async testConnection(input: Parameters<StreamlineRequests['testConnection']>[0]) {
    this.requireLiveData();
    return this.container.settingsService.testConnection(input);
  }

  async saveTeam(input: Parameters<StreamlineRequests['saveTeam']>[0]) {
    this.requireIdle();
    return this.container.settingsService.saveTeam(input);
  }

  async deleteTeam(teamId: number) {
    this.requireIdle();
    this.container.settingsService.deleteTeam(teamId);
  }

  async queryMetrics(query: Parameters<StreamlineRequests['queryMetrics']>[0]) {
    return this.container.metrics.query(query);
  }

  async checkTickets(query: Parameters<StreamlineRequests['checkTickets']>[0]) {
    return this.container.metrics.checkTickets(query);
  }

  async listSprints(teamId: number) {
    return this.container.sprints.list(teamId);
  }

  async getSprint(teamId: number, sprintId: number) {
    return this.container.sprints.get(teamId, sprintId);
  }

  async getDashboard(teamId: number) {
    requireTeam(this.container.teams, teamId);
    return this.container.settings.getDashboard(teamId) ?? defaultDashboard();
  }

  async saveDashboard(teamId: number, state: Parameters<StreamlineRequests['saveDashboard']>[1]) {
    requireTeam(this.container.teams, teamId);
    this.container.settings.saveDashboard(teamId, state);
  }

  async sync(teamId?: number) {
    this.requireLiveData();
    return this.container.sync.sync(teamId, this.options.onSyncProgress);
  }

  /** Runs a sync when the chosen interval has passed. Does nothing when automatic sync is off. */
  async syncIfDue(): Promise<boolean> {
    const { settings, teams, sync } = this.container;
    const hours = loadGeneralSettings(settings, this.options.systemTimeZone).syncIntervalHours;
    const lastRun = settings.getLastReport()?.finishedAt ?? 0;
    if (this.demoMode || hours === 0 || sync.isSyncing || teams.list().length === 0) {
      return false;
    }
    if (this.options.now() - lastRun < hours * 3_600_000) {
      return false;
    }
    await this.sync();
    return true;
  }

  async setDemoMode(enabled: boolean) {
    this.requireIdle();
    this.container.close();
    for (const suffix of ['', '-wal', '-shm']) {
      rmSync(`${this.demoDatabase}${suffix}`, { force: true });
    }
    if (enabled) {
      writeFileSync(this.demoMarker, '');
    } else {
      rmSync(this.demoMarker, { force: true });
    }
    this.demoMode = enabled;
    this.container = this.open();
  }

  async resetData(includeSettings: boolean) {
    this.requireIdle();
    if (includeSettings) {
      this.container.maintenance.clearAll();
    } else {
      this.container.maintenance.clearSyncedData();
    }
  }

  async openExternal(url: string) {
    await this.options.openExternal(url);
  }

  close(): void {
    this.container.close();
  }
}
