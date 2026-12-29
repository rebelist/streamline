import type { TeamConfig } from './schemas';

/** The starting point for a new team. Kept apart from the schemas so the interface can use it without them. */
export function defaultTeamConfig(name = ''): TeamConfig {
  return {
    name,
    jira: {
      projectKey: '',
      boardId: null,
      teamField: 'Teams',
      teamValue: '',
      issueTypes: ['Bug', 'User Story', 'Spike', 'Technical Story', 'Task'],
      bugTypes: ['Bug'],
      storyPointsField: '',
      inProgressStatuses: ['In Progress'],
      doneStatuses: ['Done'],
      sprintCloseTime: '',
    },
    gitlab: { projects: [], environment: 'production', ignoredReviewers: [] },
    pagerDuty: { serviceIds: [], urgency: 'all', failureWindowHours: 24, incidents: 'all', priorities: [] },
  };
}
