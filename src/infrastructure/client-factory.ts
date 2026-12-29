import type { ClientFactory, GitLabClient, JiraClient, PagerDutyClient, SecretStore } from '../application/ports';
import type { SettingsRepository } from '../domain/repositories';
import { type SourceName, SOURCE_NAMES } from '../shared/metrics';
import { GitLabApiClient } from './gitlab/gitlab-client';
import { type FetchFn, HttpClient, normalizeBaseUrl } from './http/http-client';
import { JiraDataCenterClient } from './jira/jira-client';
import { PagerDutyApiClient } from './pagerduty/pagerduty-client';

export const DEFAULT_BASE_URLS: Record<SourceName, string> = {
  jira: '',
  gitlab: 'https://gitlab.com',
  pagerduty: 'https://api.pagerduty.com',
};

export interface HttpEnvironment {
  fetch: FetchFn;
  allowInsecureLoopback: boolean;
  sleep?: (ms: number) => Promise<void>;
}

export function createHttpClient(
  source: SourceName,
  baseUrl: string,
  token: string,
  environment: HttpEnvironment,
): HttpClient {
  const headers: Record<SourceName, Record<string, string>> = {
    jira: { Authorization: `Bearer ${token}` },
    gitlab: { 'PRIVATE-TOKEN': token },
    pagerduty: { Authorization: `Token token=${token}`, Accept: 'application/vnd.pagerduty+json;version=2' },
  };
  return new HttpClient({
    serviceName: SOURCE_NAMES[source],
    baseUrl: normalizeBaseUrl(baseUrl, environment.allowInsecureLoopback),
    headers: headers[source],
    fetch: environment.fetch,
    sleep: environment.sleep,
  });
}

export function createApiClient(source: 'jira', http: HttpClient): JiraClient;
export function createApiClient(source: 'gitlab', http: HttpClient): GitLabClient;
export function createApiClient(source: 'pagerduty', http: HttpClient): PagerDutyClient;
export function createApiClient(source: SourceName, http: HttpClient): JiraClient | GitLabClient | PagerDutyClient;
export function createApiClient(source: SourceName, http: HttpClient): JiraClient | GitLabClient | PagerDutyClient {
  switch (source) {
    case 'jira':
      return new JiraDataCenterClient(http);
    case 'gitlab':
      return new GitLabApiClient(http);
    case 'pagerduty':
      return new PagerDutyApiClient(http);
  }
}

export class StoredConnectionClientFactory implements ClientFactory {
  constructor(
    private readonly settings: SettingsRepository,
    private readonly secrets: SecretStore,
    private readonly environment: HttpEnvironment,
  ) {}

  jira(): JiraClient | null {
    const http = this.http('jira');
    return http && createApiClient('jira', http);
  }

  gitlab(): GitLabClient | null {
    const http = this.http('gitlab');
    return http && createApiClient('gitlab', http);
  }

  pagerDuty(): PagerDutyClient | null {
    const http = this.http('pagerduty');
    return http && createApiClient('pagerduty', http);
  }

  private http(source: SourceName): HttpClient | null {
    const baseUrl = this.settings.getBaseUrl(source);
    const token = baseUrl ? this.secrets.get(source) : null;
    return baseUrl && token ? createHttpClient(source, baseUrl, token, this.environment) : null;
  }
}
