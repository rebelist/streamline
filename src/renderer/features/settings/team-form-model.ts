import type { TeamConfig } from '../../../shared/schemas';

/** The team form edits everything as text; lists are separated by commas or new lines. */
export interface TeamFormValues {
  name: string;
  projectKey: string;
  boardId: string;
  teamField: string;
  teamValue: string;
  issueTypes: string;
  bugTypes: string;
  storyPointsField: string;
  inProgressStatuses: string;
  doneStatuses: string;
  sprintCloseTime: string;
  projects: string;
  environment: string;
  ignoredReviewers: string;
  serviceIds: string;
  urgency: TeamConfig['pagerDuty']['urgency'];
  failureWindowHours: string;
  incidents: TeamConfig['pagerDuty']['incidents'];
  priorities: string;
}

export function splitList(text: string): string[] {
  return [...new Set(text.split(/[,\n]/).map((item) => item.trim()).filter(Boolean))];
}

export function toFormValues({ name, jira, gitlab, pagerDuty }: TeamConfig): TeamFormValues {
  return {
    name,
    projectKey: jira.projectKey,
    boardId: jira.boardId === null ? '' : String(jira.boardId),
    teamField: jira.teamField,
    teamValue: jira.teamValue,
    issueTypes: jira.issueTypes.join(', '),
    bugTypes: jira.bugTypes.join(', '),
    storyPointsField: jira.storyPointsField,
    inProgressStatuses: jira.inProgressStatuses.join(', '),
    doneStatuses: jira.doneStatuses.join(', '),
    sprintCloseTime: jira.sprintCloseTime,
    projects: gitlab.projects.join('\n'),
    environment: gitlab.environment,
    ignoredReviewers: gitlab.ignoredReviewers.join(', '),
    serviceIds: pagerDuty.serviceIds.join(', '),
    urgency: pagerDuty.urgency,
    failureWindowHours: String(pagerDuty.failureWindowHours),
    incidents: pagerDuty.incidents,
    priorities: pagerDuty.priorities.join(', '),
  };
}

export function toTeamConfig(values: TeamFormValues): TeamConfig {
  return {
    name: values.name.trim(),
    jira: {
      projectKey: values.projectKey.trim(),
      boardId: values.boardId.trim() === '' ? null : Number(values.boardId),
      teamField: values.teamField.trim(),
      teamValue: values.teamValue.trim(),
      issueTypes: splitList(values.issueTypes),
      bugTypes: splitList(values.bugTypes),
      storyPointsField: values.storyPointsField.trim(),
      inProgressStatuses: splitList(values.inProgressStatuses),
      doneStatuses: splitList(values.doneStatuses),
      sprintCloseTime: values.sprintCloseTime,
    },
    gitlab: {
      projects: splitList(values.projects),
      environment: values.environment.trim(),
      ignoredReviewers: splitList(values.ignoredReviewers),
    },
    pagerDuty: {
      serviceIds: splitList(values.serviceIds),
      urgency: values.urgency,
      failureWindowHours: Number(values.failureWindowHours),
      incidents: values.incidents,
      priorities: splitList(values.priorities),
    },
  };
}
