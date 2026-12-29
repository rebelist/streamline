import type { Sprint } from '../domain/entities';
import { buildSprintReport } from '../domain/sprint-report';
import type { SprintDetail, SprintSummary } from '../shared/types';
import { loadWorkContext, requireTeam, type WorkspaceDependencies } from './workspace';

export class SprintService {
  constructor(private readonly dependencies: WorkspaceDependencies) {}

  /** Newest first. */
  list(teamId: number): SprintSummary[] {
    const report = this.reporter(teamId);
    return this.dependencies.workItems
      .listSprints(teamId)
      .filter((sprint) => sprint.state !== 'future')
      .reverse()
      .map((sprint) => {
        const { tickets, ...summary } = report(sprint);
        return summary;
      })
      // A board is often shared; leave out sprints where this team had nothing.
      .filter((summary) => summary.committed.count + summary.added.count > 0);
  }

  get(teamId: number, sprintId: number): SprintDetail {
    const sprint = this.dependencies.workItems.listSprints(teamId).find((candidate) => candidate.id === sprintId);
    if (!sprint) {
      throw new Error('That sprint is not stored. Run a sync and try again.');
    }
    return this.reporter(teamId)(sprint);
  }

  private reporter(teamId: number): (sprint: Sprint) => SprintDetail {
    const team = requireTeam(this.dependencies.teams, teamId);
    const { tickets, calculator, ticketUrl } = loadWorkContext(this.dependencies, team);
    const byKey = new Map(tickets.map((ticket) => [ticket.key, ticket]));
    const members = this.dependencies.workItems.listSprintMembers(teamId);

    return (sprint) =>
      buildSprintReport({
        sprint,
        tickets: members
          .filter((member) => member.sprintId === sprint.id)
          .flatMap((member) => byKey.get(member.ticketKey) ?? []),
        calculator,
        now: this.dependencies.now(),
        sprintCloseTime: team.jira.sprintCloseTime,
        ticketUrl,
      });
  }
}
