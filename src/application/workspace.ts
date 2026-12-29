import type {
  DeliveryRepository,
  SettingsRepository,
  SyncStateRepository,
  TeamRepository,
  WorkItemRepository,
} from '../domain/repositories';
import { type AnalyzedTicket, analyzeTicket } from '../domain/ticket-lifecycle';
import { type WorkCalendar, WorkingTimeCalculator } from '../domain/working-time';
import type { GeneralSettings, Team } from '../shared/schemas';
import { loadGeneralSettings } from './general-settings';

export type CalendarFactory = (holidayRegion: string, workDays: number[]) => WorkCalendar;

/** What the read side needs to answer questions about a team. */
export interface WorkspaceDependencies {
  teams: TeamRepository;
  workItems: WorkItemRepository;
  delivery: DeliveryRepository;
  syncState: SyncStateRepository;
  settings: SettingsRepository;
  createCalendar: CalendarFactory;
  now: () => number;
  systemTimeZone: string;
}

export function requireTeam(teams: TeamRepository, teamId: number): Team {
  const team = teams.find(teamId);
  if (!team) {
    throw new Error('That team no longer exists.');
  }
  return team;
}

export function createCalculator(general: GeneralSettings, createCalendar: CalendarFactory): WorkingTimeCalculator {
  return new WorkingTimeCalculator(createCalendar(general.holidayRegion, general.workDays), {
    timeZone: general.timeZone,
    startsAt: general.workdayStart,
    endsAt: general.workdayEnd,
    hoursPerDay: general.workdayHours,
  });
}

export function loadWorkContext(dependencies: WorkspaceDependencies, team: Team) {
  const general = loadGeneralSettings(dependencies.settings, dependencies.systemTimeZone);
  const tickets: AnalyzedTicket[] = dependencies.workItems
    .listTickets(team.id)
    .map((ticket) => analyzeTicket(ticket, team.jira));
  const jiraUrl = dependencies.settings.getBaseUrl('jira');

  return {
    general,
    tickets,
    calculator: createCalculator(general, dependencies.createCalendar),
    ticketUrl: (key: string) => (jiraUrl ? `${jiraUrl}/browse/${encodeURIComponent(key)}` : null),
  };
}
