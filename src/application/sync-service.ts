import { DateTime } from 'luxon';
import type { MergeRequest, Sprint } from '../domain/entities';
import type {
  DeliveryRepository,
  SettingsRepository,
  SyncStateRepository,
  TeamRepository,
  WorkItemRepository,
} from '../domain/repositories';
import type { SourceName } from '../shared/metrics';
import type { Team } from '../shared/schemas';
import type { SourceSyncResult, SyncProgress, SyncReport } from '../shared/types';
import { loadGeneralSettings } from './general-settings';
import type { ClientFactory, GitLabClient, JiraClient, JiraTicketQuery, MergeRequestSummary } from './ports';

/** Re-reads a little before the last sync, to cover clock differences between machines. */
const OVERLAP_MS = 10 * 60_000;
const DAY_MS = 86_400_000;

export interface SyncDependencies {
  teams: TeamRepository;
  workItems: WorkItemRepository;
  delivery: DeliveryRepository;
  syncState: SyncStateRepository;
  settings: SettingsRepository;
  clients: ClientFactory;
  now: () => number;
  systemTimeZone: string;
}

type Progress = (message: string) => void;

interface Run {
  team: Team;
  startedAt: number;
  historyStart: number;
  progress: Progress;
}

interface Outcome {
  status: 'ok' | 'skipped';
  message: string;
  records: number;
}

const skipped = (message: string): Outcome => ({ status: 'skipped', message, records: 0 });

/**
 * Copies data from Jira, GitLab and PagerDuty into the local database. Only what changed since the
 * last successful run is requested; history that is already stored is not fetched again.
 */
export class SyncService {
  private running: Promise<SyncReport> | null = null;

  constructor(private readonly dependencies: SyncDependencies) {}

  get isSyncing(): boolean {
    return this.running !== null;
  }

  /** Syncs one team, or all teams. A request made during a run joins that run. */
  sync(teamId?: number, onProgress: (progress: SyncProgress) => void = () => {}): Promise<SyncReport> {
    this.running ??= this.run(teamId, onProgress).finally(() => {
      this.running = null;
    });
    return this.running;
  }

  private async run(teamId: number | undefined, onProgress: (progress: SyncProgress) => void): Promise<SyncReport> {
    const { teams, settings, now, systemTimeZone } = this.dependencies;
    const startedAt = now();
    const general = loadGeneralSettings(settings, systemTimeZone);
    const historyStart = DateTime.fromMillis(startedAt).minus({ months: general.historyMonths }).toMillis();
    const selected = teams.list().filter((team) => teamId === undefined || team.id === teamId);
    const results: SourceSyncResult[] = [];

    const sources: [SourceName, (run: Run) => Promise<Outcome>][] = [
      ['jira', (run) => this.syncJira(run)],
      ['gitlab', (run) => this.syncGitLab(run)],
      ['pagerduty', (run) => this.syncPagerDuty(run)],
    ];

    for (const team of selected) {
      for (const [source, syncSource] of sources) {
        const progress: Progress = (message) => onProgress({ teamName: team.name, source, message });
        const identity = { teamId: team.id, teamName: team.name, source };
        // One source failing must not stop the others.
        try {
          results.push({ ...identity, ...(await syncSource({ team, startedAt, historyStart, progress })) });
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          results.push({ ...identity, status: 'error', message, records: 0 });
        }
      }
    }

    const report = { startedAt, finishedAt: now(), results };
    settings.saveLastReport(report);
    return report;
  }

  /**
   * Works out what to request for a resource: everything since the history start the first time,
   * and afterwards only what changed.
   */
  private windowFor(run: Run, resource: string): { since: number; historyFrom: number } {
    const state = this.dependencies.syncState.find(run.team.id, resource);
    // Asking for more history than before means the older part has to be loaded.
    if (!state || run.historyStart < state.historyFrom - DAY_MS) {
      return { since: run.historyStart, historyFrom: run.historyStart };
    }
    return { since: state.syncedUntil - OVERLAP_MS, historyFrom: state.historyFrom };
  }

  private complete(run: Run, resource: string, historyFrom: number): void {
    this.dependencies.syncState.save(run.team.id, resource, { syncedUntil: run.startedAt, historyFrom });
  }

  private async syncJira(run: Run): Promise<Outcome> {
    const { clients, workItems, now } = this.dependencies;
    const client = clients.jira();
    if (!client) {
      return skipped('Jira is not connected.');
    }
    const { jira } = run.team;
    if (!jira.projectKey) {
      return skipped('No Jira project is set for this team.');
    }

    run.progress('Fetching tickets');
    const window = this.windowFor(run, 'jira:tickets');
    let records = 0;
    const stored = workItems.listTicketKeys(run.team.id);
    const query = {
      projectKey: jira.projectKey,
      teamField: jira.teamField,
      teamValue: jira.teamValue,
      issueTypes: jira.issueTypes,
      storyPointsField: jira.storyPointsField || (await client.findStoryPointsField()),
      updatedSince: window.since,
      now: now(),
    };
    await client.searchTickets(query, (tickets) => {
      workItems.upsertTickets(run.team.id, tickets);
      records += tickets.length;
      run.progress(`Fetched ${records} tickets`);
    });
    this.complete(run, 'jira:tickets', window.historyFrom);
    // Everything stored was updated since the history began; a day of margin keeps the edge safe.
    const removed = await this.removeMissing(run, client, { ...query, updatedSince: window.historyFrom - DAY_MS }, stored);

    if (jira.boardId !== null) {
      await this.syncSprints(run, jira.boardId, window.historyFrom);
    }
    const gone = removed > 0 ? ` ${removed} removed: deleted or moved in Jira.` : '';
    return { status: 'ok', message: `${records} tickets updated.${gone}`, records };
  }

  /**
   * Changed tickets do not include deleted or moved ones, so the stored keys are compared with what Jira lists now.
   */
  private async removeMissing(run: Run, client: JiraClient, query: JiraTicketQuery, stored: string[]): Promise<number> {
    if (stored.length === 0) {
      return 0;
    }
    run.progress('Looking for deleted or moved tickets');
    const current = await client.listTicketKeys(query);
    // An empty answer more likely means lost access than every ticket being gone.
    if (current === null || current.length === 0) {
      return 0;
    }
    const listed = new Set(current);
    const missing = stored.filter((key) => !listed.has(key));
    this.dependencies.workItems.deleteTickets(run.team.id, missing);
    return missing.length;
  }

  private async syncSprints(run: Run, boardId: number, historyFrom: number): Promise<void> {
    const { clients, workItems } = this.dependencies;
    const client = clients.jira();
    if (!client) {
      return;
    }
    run.progress('Fetching sprints');
    const sprints = await client.listSprints(boardId);
    workItems.upsertSprints(run.team.id, sprints);

    const finalized = workItems.finalizedSprintIds(run.team.id);
    const isOutOfRange = (sprint: Sprint) => sprint.completedAt !== null && sprint.completedAt < historyFrom;
    for (const sprint of sprints) {
      // A closed sprint never changes, so its tickets are fetched once.
      if (finalized.has(sprint.id) || isOutOfRange(sprint)) {
        continue;
      }
      run.progress(`Fetching ${sprint.name}`);
      workItems.replaceSprintMembers(run.team.id, sprint.id, await client.listSprintTicketKeys(sprint.id));
      if (sprint.state === 'closed') {
        workItems.markSprintFinalized(run.team.id, sprint.id);
      }
    }
  }

  private async syncGitLab(run: Run): Promise<Outcome> {
    const { clients, delivery } = this.dependencies;
    const client = clients.gitlab();
    if (!client) {
      return skipped('GitLab is not connected.');
    }
    const { gitlab } = run.team;
    if (gitlab.projects.length === 0) {
      return skipped('No GitLab projects are set for this team.');
    }

    let deployments = 0;
    let mergeRequests = 0;
    for (const project of gitlab.projects) {
      run.progress(`Fetching deployments of ${project}`);
      const deploymentResource = `gitlab:deployments:${project}`;
      const deploymentWindow = this.windowFor(run, deploymentResource);
      await client.listDeployments(project, gitlab.environment, deploymentWindow.since, (items) => {
        delivery.upsertDeployments(run.team.id, items);
        deployments += items.length;
      });
      this.complete(run, deploymentResource, deploymentWindow.historyFrom);

      run.progress(`Fetching merge requests of ${project}`);
      const mergeResource = `gitlab:merge_requests:${project}`;
      const mergeWindow = this.windowFor(run, mergeResource);
      await client.listMergeRequests(project, mergeWindow.since, async (items) => {
        const enriched: MergeRequest[] = [];
        for (const summary of items) {
          const known = delivery.findMergeRequest(run.team.id, summary.projectId, summary.iid);
          const review = await this.reviewOf(client, run.team, summary, known);
          const { firstCommitAt = null, changedLines = null } = known ?? {};
          enriched.push({ ...summary, ...review, firstCommitAt, changedLines });
        }
        delivery.upsertMergeRequests(run.team.id, enriched);
        mergeRequests += items.length;
        run.progress(`Fetched ${mergeRequests} merge requests`);
      });
      this.complete(run, mergeResource, mergeWindow.historyFrom);
      await this.readMergeDetails(run, client, project, mergeWindow.historyFrom);
    }

    return {
      status: 'ok',
      message: `${deployments} deployments and ${mergeRequests} merge requests updated.`,
      records: deployments + mergeRequests,
    };
  }

  /**
   * Reads the first commit and the size of each merged request once. Each is saved at once, so an interrupted run
   * resumes where it stopped.
   */
  private async readMergeDetails(run: Run, client: GitLabClient, project: string, historyFrom: number): Promise<void> {
    const { delivery } = this.dependencies;
    const missing = delivery
      .listMergeRequests(run.team.id)
      .filter((request) => request.projectId === project)
      .filter((request) => request.firstCommitAt === null || request.changedLines === null)
      .filter((request) => request.mergedAt !== null && request.mergedAt >= historyFrom);
    for (const [index, request] of missing.entries()) {
      run.progress(`Reading merge request details of ${project}: ${index + 1} of ${missing.length}`);
      // A request without commits falls back to its creation, so that it is not asked about again.
      const firstCommitAt =
        request.firstCommitAt ?? (await client.getFirstCommitAt(project, request.iid)) ?? request.createdAt;
      const changedLines = request.changedLines ?? (await client.getChangedLines(project, request.iid));
      delivery.upsertMergeRequests(run.team.id, [{ ...request, firstCommitAt, changedLines }]);
    }
  }

  private async reviewOf(
    client: GitLabClient,
    team: Team,
    summary: MergeRequestSummary,
    known: MergeRequest | null,
  ) {
    // The first review cannot change once it happened, and an untouched request has nothing new.
    if (known && (known.firstReviewAt !== null || known.updatedAt === summary.updatedAt)) {
      return { readyAt: known.readyAt, firstReviewAt: known.firstReviewAt };
    }
    return client.getReviewTimeline(summary, team.gitlab.ignoredReviewers);
  }

  private async syncPagerDuty(run: Run): Promise<Outcome> {
    const { clients, delivery, now } = this.dependencies;
    const client = clients.pagerDuty();
    if (!client) {
      return skipped('PagerDuty is not connected.');
    }
    const { serviceIds } = run.team.pagerDuty;
    if (serviceIds.length === 0) {
      return skipped('No PagerDuty services are set for this team.');
    }

    run.progress('Fetching incidents');
    const window = this.windowFor(run, 'pagerduty:incidents');
    // PagerDuty filters by creation time, so reach back far enough to refresh incidents still open.
    const openSince = delivery
      .listIncidents(run.team.id)
      .filter((incident) => incident.resolvedAt === null && incident.createdAt >= window.historyFrom)
      .map((incident) => incident.createdAt - 60_000);
    let records = 0;
    await client.listIncidents(serviceIds, Math.min(window.since, ...openSince), now(), (incidents) => {
      delivery.upsertIncidents(run.team.id, incidents);
      records += incidents.length;
    });
    this.complete(run, 'pagerduty:incidents', window.historyFrom);

    return { status: 'ok', message: `${records} incidents updated.`, records };
  }
}
