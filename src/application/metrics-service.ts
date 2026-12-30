import { calculateMetric, type MetricContext } from '../domain/metrics';
import { sprintCutoff } from '../domain/sprint-report';
import { checkTickets } from '../domain/ticket-checks';
import { calendarPeriods, previousInterval, rangeToInterval, resolveGranularity, sprintPeriods } from '../domain/periods';
import { followsTicketType, type MetricId, METRICS, type SourceName, SOURCE_NAMES } from '../shared/metrics';
import type { DateRangeQuery, MetricsQuery, Team } from '../shared/schemas';
import type { MetricResult, TicketCheck } from '../shared/types';
import { loadWorkContext, requireTeam, type WorkspaceDependencies } from './workspace';

/** A range and the history setting count months from slightly different days. */
const COVERAGE_TOLERANCE_MS = 2 * 86_400_000;

/** The tickets of one type, or all of them. */
function ofType<T extends { type: string }>(tickets: T[], type: string | null | undefined): T[] {
  return type ? tickets.filter((ticket) => ticket.type.toLowerCase() === type.toLowerCase()) : tickets;
}

export class MetricsService {
  constructor(private readonly dependencies: WorkspaceDependencies) {}

  query(query: MetricsQuery): MetricResult[] {
    const { teams, workItems, delivery, now } = this.dependencies;
    const team = requireTeam(teams, query.teamId);
    const { general, tickets, calculator, ticketUrl } = loadWorkContext(this.dependencies, team);

    const interval = rangeToInterval(query.from, query.to, general.timeZone);
    const granularity = resolveGranularity(query.granularity, interval);
    const periods =
      granularity === 'sprint'
        ? sprintPeriods(
            workItems.listSprints(team.id),
            workItems.listSprintMembers(team.id),
            interval,
            now(),
            (sprint) => sprintCutoff(sprint, team.jira.sprintCloseTime, general.timeZone, now()),
          )
        : calendarPeriods(interval, granularity, general.timeZone);

    const context: MetricContext = {
      interval,
      previous: previousInterval(query.from, query.to, general.timeZone),
      periods,
      now: now(),
      calculator,
      tickets,
      deployments: delivery
        .listDeployments(team.id)
        .filter((deployment) => deployment.environment === team.gitlab.environment),
      incidents: delivery.listIncidents(team.id),
      mergeRequests: delivery.listMergeRequests(team.id),
      options: {
        bugTypes: team.jira.bugTypes,
        failureWindowHours: team.pagerDuty.failureWindowHours,
        incidentUrgency: team.pagerDuty.urgency,
        countedIncidents: team.pagerDuty.incidents,
        priorities: team.pagerDuty.priorities,
        workflow: team.jira,
      },
      ticketUrl,
    };

    const hasData: Record<SourceName, boolean> = {
      jira: tickets.length > 0,
      gitlab: context.deployments.length > 0 || context.mergeRequests.length > 0,
      pagerduty: context.incidents.length > 0,
    };

    const chosen = ofType(tickets, query.ticketType);

    return query.metrics.map((id): MetricResult => {
      for (const source of METRICS[id].sources) {
        const message = this.missing(team, source, hasData[source]);
        if (message) {
          return { id, status: 'unavailable', message };
        }
      }
      const unread = this.unreadDetail(id, context);
      if (unread) {
        return { id, status: 'unavailable', message: unread };
      }
      const data = calculateMetric(id, followsTicketType(id) ? { ...context, tickets: chosen } : context);
      // A comparison with a period that was only partly downloaded would be badly wrong.
      return { id, status: 'ok', ...data, previous: this.covers(team, id, context.previous.start) ? data.previous : null };
    });
  }

  /** Tickets whose history would make the numbers misleading, so that the team can look at them. */
  checkTickets({ teamId, from, to, ticketType }: DateRangeQuery): TicketCheck[] {
    const { teams, delivery } = this.dependencies;
    const team = requireTeam(teams, teamId);
    const { general, tickets, calculator, ticketUrl } = loadWorkContext(this.dependencies, team);
    // All tickets are read first, so that the usual waiting statuses are learnt from the whole team.
    const checks = checkTickets({
      tickets,
      mergeRequests: delivery.listMergeRequests(team.id),
      workflow: team.jira,
      interval: rangeToInterval(from, to, general.timeZone),
      calculator,
      ticketUrl,
    });
    const keys = new Set(ofType(tickets, ticketType).map((ticket) => ticket.key));
    return checks.filter((check) => keys.has(check.key));
  }

  /** Explains when a source has data but lacks a detail the metric needs. A zero would mislead there. */
  private unreadDetail(id: MetricId, context: MetricContext): string | null {
    const merged = context.mergeRequests.filter((request) => request.mergedAt !== null);
    if (id === 'changeLeadTime' && merged.length > 0 && merged.every((request) => request.firstCommitAt === null)) {
      return 'Run a sync to read commit dates from GitLab.';
    }
    if (id === 'mergeRequestSize' && merged.length > 0 && merged.every((request) => request.changedLines === null)) {
      return 'Run a sync to read change sizes from GitLab.';
    }
    const needsPriority = id === 'changeFailureRate' || id === 'recoveryTime';
    const { incidents, options } = context;
    if (needsPriority && options.countedIncidents === 'prioritized' && incidents.length > 0) {
      if (incidents.every((incident) => incident.priority === null)) {
        return 'No stored incident has a priority. Run a sync, or count every incident in the team settings.';
      }
    }
    return null;
  }

  /** Whether the stored history reaches back to the given moment for everything the metric reads. */
  private covers(team: Team, id: MetricId, start: number): boolean {
    const projects = (kind: string) => team.gitlab.projects.map((project) => `gitlab:${kind}:${project}`);
    const resources: Record<SourceName, string[]> = {
      jira: ['jira:tickets'],
      gitlab:
        id === 'changeLeadTime'
          ? [...projects('deployments'), ...projects('merge_requests')]
          : projects(id === 'reviewTurnaround' || id === 'mergeRequestSize' ? 'merge_requests' : 'deployments'),
      pagerduty: ['pagerduty:incidents'],
    };
    return METRICS[id].sources
      .flatMap((source) => resources[source])
      .every((resource) => {
        const state = this.dependencies.syncState.find(team.id, resource);
        // Nothing was synced for demo data, which is complete as it is.
        return state === null || start >= state.historyFrom - COVERAGE_TOLERANCE_MS;
      });
  }

  /** Explains what is missing before a source can feed a metric, or returns null when it can. */
  private missing(team: Team, source: SourceName, hasData: boolean): string | null {
    if (hasData || this.hasSynced(team, source)) {
      return null;
    }
    const name = SOURCE_NAMES[source];
    if (!this.dependencies.settings.getBaseUrl(source)) {
      return `Connect ${name} in Settings.`;
    }
    const scope: Record<SourceName, [boolean, string]> = {
      jira: [team.jira.projectKey !== '', 'Set a Jira project for this team in Settings.'],
      gitlab: [team.gitlab.projects.length > 0, 'Add GitLab projects to this team in Settings.'],
      pagerduty: [team.pagerDuty.serviceIds.length > 0, 'Add PagerDuty services to this team in Settings.'],
    };
    const [isScoped, hint] = scope[source];
    return isScoped ? `Run a sync to load data from ${name}.` : hint;
  }

  private hasSynced(team: Team, source: SourceName): boolean {
    const resources: Record<SourceName, string[]> = {
      jira: ['jira:tickets'],
      gitlab: team.gitlab.projects.map((project) => `gitlab:deployments:${project}`),
      pagerduty: ['pagerduty:incidents'],
    };
    return resources[source].some((resource) => this.dependencies.syncState.find(team.id, resource) !== null);
  }
}
