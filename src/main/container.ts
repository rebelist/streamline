import { existsSync } from 'node:fs';
import { MetricsService } from '../application/metrics-service';
import { SettingsService } from '../application/settings-service';
import { SprintService } from '../application/sprint-service';
import { SyncService } from '../application/sync-service';
import type { WorkspaceDependencies } from '../application/workspace';
import { HolidayCalendar } from '../infrastructure/calendar/holiday-calendar';
import {
  createApiClient,
  createHttpClient,
  DEFAULT_BASE_URLS,
  type HttpEnvironment,
  StoredConnectionClientFactory,
} from '../infrastructure/client-factory';
import { seedDemoData } from '../infrastructure/demo/demo-data';
import { normalizeBaseUrl } from '../infrastructure/http/http-client';
import { EncryptedSecretStore, type Encryptor } from '../infrastructure/secrets/encrypted-secret-store';
import { openDatabase } from '../infrastructure/sqlite/database';
import { SqliteDeliveryRepository } from '../infrastructure/sqlite/delivery-repository';
import {
  SqliteDataMaintenance,
  SqliteSettingsRepository,
  SqliteSyncStateRepository,
} from '../infrastructure/sqlite/state-repositories';
import { SqliteTeamRepository } from '../infrastructure/sqlite/team-repository';
import { SqliteWorkItemRepository } from '../infrastructure/sqlite/work-item-repository';

export interface ContainerOptions {
  databasePath: string;
  /** Fills a new database with made-up teams. */
  demo: boolean;
  encryptor: Encryptor;
  http: HttpEnvironment;
  now: () => number;
  systemTimeZone: string;
}

/** The composition root: every service is built and wired here. */
export function createContainer(options: ContainerOptions) {
  const needsSeed = options.demo && !existsSync(options.databasePath);
  const db = openDatabase(options.databasePath);

  const teams = new SqliteTeamRepository(db);
  const workItems = new SqliteWorkItemRepository(db);
  const delivery = new SqliteDeliveryRepository(db);
  const syncState = new SqliteSyncStateRepository(db);
  const settings = new SqliteSettingsRepository(db);
  const maintenance = new SqliteDataMaintenance(db);
  const secrets = new EncryptedSecretStore(db, options.encryptor);

  if (needsSeed) {
    db.transaction(() => seedDemoData({ teams, workItems, delivery, syncState }, options.now()))();
  }

  const createCalendar = (region: string, workDays: number[]) => new HolidayCalendar(region, workDays);
  const workspace: WorkspaceDependencies = {
    teams,
    workItems,
    delivery,
    syncState,
    settings,
    createCalendar,
    now: options.now,
    systemTimeZone: options.systemTimeZone,
  };

  return {
    teams,
    settings,
    secrets,
    syncState,
    maintenance,
    metrics: new MetricsService(workspace),
    sprints: new SprintService(workspace),
    sync: new SyncService({
      ...workspace,
      clients: new StoredConnectionClientFactory(settings, secrets, options.http),
    }),
    settingsService: new SettingsService({
      teams,
      settings,
      secrets,
      maintenance,
      createCalendar,
      normalizeUrl: (url) => normalizeBaseUrl(url, options.http.allowInsecureLoopback),
      testConnection: (source, baseUrl, token) =>
        createApiClient(source, createHttpClient(source, baseUrl, token, options.http)).testConnection(),
      defaultBaseUrls: DEFAULT_BASE_URLS,
      systemTimeZone: options.systemTimeZone,
    }),
    close: () => db.close(),
  };
}

export type Container = ReturnType<typeof createContainer>;
