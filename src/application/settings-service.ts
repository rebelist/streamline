import type { DataMaintenance, SettingsRepository, TeamRepository } from '../domain/repositories';
import type { SourceName } from '../shared/metrics';
import type { ConnectionInput, GeneralSettings, Team, TeamInput } from '../shared/schemas';
import type { ActionResult, ConnectionView, SettingsView } from '../shared/types';
import { loadGeneralSettings } from './general-settings';
import type { SecretStore } from './ports';
import type { CalendarFactory } from './workspace';

const SOURCES: SourceName[] = ['jira', 'gitlab', 'pagerduty'];

export interface SettingsDependencies {
  teams: TeamRepository;
  settings: SettingsRepository;
  secrets: SecretStore;
  maintenance: DataMaintenance;
  createCalendar: CalendarFactory;
  normalizeUrl: (url: string) => string;
  testConnection: (source: SourceName, baseUrl: string, token: string) => Promise<string>;
  defaultBaseUrls: Record<SourceName, string>;
  systemTimeZone: string;
}

/** Team options that decide what gets fetched. Changing one makes the stored data stale. */
const scopeOf: Record<'jira' | 'pagerduty', (team: TeamInput['config']) => unknown> = {
  jira: ({ jira }) => [
    jira.projectKey,
    jira.boardId,
    jira.teamField,
    jira.teamValue,
    jira.issueTypes,
    jira.storyPointsField,
  ],
  pagerduty: ({ pagerDuty }) => pagerDuty.serviceIds,
};

export class SettingsService {
  constructor(private readonly dependencies: SettingsDependencies) {}

  view(): SettingsView {
    const { teams, settings, systemTimeZone } = this.dependencies;
    return {
      general: loadGeneralSettings(settings, systemTimeZone),
      connections: this.connections(),
      teams: teams.list(),
    };
  }

  connections(): ConnectionView[] {
    return SOURCES.map((source) => this.connection(source));
  }

  saveGeneral(general: GeneralSettings): void {
    // Throws for a holiday region that does not exist, before anything is saved.
    this.dependencies.createCalendar(general.holidayRegion, general.workDays);
    this.dependencies.settings.saveGeneral(general);
  }

  saveConnection({ source, baseUrl, token }: ConnectionInput): ConnectionView {
    const { settings, secrets, maintenance, normalizeUrl } = this.dependencies;
    const url = normalizeUrl(baseUrl);
    const previous = settings.getBaseUrl(source);

    if (!token) {
      if (!secrets.has(source)) {
        throw new Error('Enter an API token.');
      }
      this.requireSameServer(previous, url);
    }
    if (token) {
      secrets.set(source, token);
    }
    // A different address means different data, also when the earlier connection was removed.
    const dataFrom = settings.getLastBaseUrl(source);
    if (dataFrom !== null && dataFrom !== url) {
      maintenance.clearSource(source);
    }
    settings.saveBaseUrl(source, url);
    return this.connection(source);
  }

  removeConnection(source: SourceName): void {
    this.dependencies.secrets.delete(source);
    this.dependencies.settings.deleteBaseUrl(source);
  }

  async testConnection({ source, baseUrl, token }: ConnectionInput): Promise<ActionResult> {
    try {
      const url = this.dependencies.normalizeUrl(baseUrl);
      let secret = token;
      if (!secret) {
        this.requireSameServer(this.dependencies.settings.getBaseUrl(source), url);
        secret = this.dependencies.secrets.get(source) ?? undefined;
      }
      if (!secret) {
        throw new Error('Enter an API token.');
      }
      return { ok: true, message: await this.dependencies.testConnection(source, url, secret) };
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : String(error) };
    }
  }

  saveTeam({ id, config }: TeamInput): Team {
    const { teams, maintenance } = this.dependencies;
    const clash = teams.list().find((team) => team.id !== id && team.name.toLowerCase() === config.name.toLowerCase());
    if (clash) {
      throw new Error(`A team called ${clash.name} already exists.`);
    }
    if (id === undefined) {
      return teams.insert(config);
    }

    const previous = teams.find(id);
    const saved = teams.update(id, config);
    if (previous) {
      for (const source of ['jira', 'pagerduty'] as const) {
        if (JSON.stringify(scopeOf[source](previous)) !== JSON.stringify(scopeOf[source](config))) {
          maintenance.clearSource(source, id);
        }
      }
      this.dropStaleGitLabData(id, previous.gitlab, config.gitlab);
    }
    return saved;
  }

  deleteTeam(teamId: number): void {
    this.dependencies.teams.delete(teamId);
  }

  /** Drops only what an edit made wrong, so that unchanged history is not downloaded again. */
  private dropStaleGitLabData(teamId: number, previous: Team['gitlab'], next: Team['gitlab']): void {
    const { maintenance } = this.dependencies;
    // A project that was added has no sync state, so the next sync loads its history anyway.
    maintenance.removeProjects(teamId, previous.projects.filter((project) => !next.projects.includes(project)));
    if (previous.environment !== next.environment) {
      maintenance.clearDeployments(teamId);
    }
    if (JSON.stringify(previous.ignoredReviewers) !== JSON.stringify(next.ignoredReviewers)) {
      maintenance.clearMergeRequests(teamId);
    }
  }

  /** A stored token is only ever sent to the server it was entered for. */
  private requireSameServer(previous: string | null, next: string): void {
    if (previous === null || new URL(previous).origin !== new URL(next).origin) {
      throw new Error('The server address changed, so enter the API token again.');
    }
  }

  private connection(source: SourceName): ConnectionView {
    const { settings, secrets, defaultBaseUrls } = this.dependencies;
    const stored = settings.getBaseUrl(source);
    return { source, baseUrl: stored ?? defaultBaseUrls[source], hasToken: stored !== null && secrets.has(source) };
  }
}
