import { z } from 'zod';
import { METRIC_IDS } from './metrics';

function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export const isoDateSchema = z
  .string()
  .regex(/^20\d{2}-\d{2}-\d{2}$/, 'Use the format YYYY-MM-DD, from the year 2000');
const clockTimeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use the format HH:MM');
const listSchema = z.array(z.string().trim().min(1)).max(100);

export const generalSettingsSchema = z
  .object({
    timeZone: z.string().refine(isTimeZone, 'Unknown time zone'),
    holidayRegion: z
      .string()
      .trim()
      .regex(/^[A-Z]{2}(-[A-Z0-9]{1,3})?$/, 'Use a country code such as DE, or DE-BY'),
    workdayStart: clockTimeSchema,
    workdayEnd: clockTimeSchema,
    workdayHours: z.number().positive().max(24),
    workDays: z.array(z.number().int().min(1).max(7)).min(1),
    historyMonths: z.number().int().min(1).max(60),
    syncIntervalHours: z.union([z.literal(0), z.literal(1), z.literal(4), z.literal(24)]),
  })
  .refine((value) => value.workdayStart < value.workdayEnd, {
    message: 'The workday must start before it ends',
    path: ['workdayEnd'],
  });
export type GeneralSettings = z.infer<typeof generalSettingsSchema>;

export const teamConfigSchema = z.object({
  name: z.string().trim().min(1, 'Give the team a name').max(60),
  jira: z.object({
    projectKey: z
      .string()
      .trim()
      .regex(/^([A-Za-z][A-Za-z0-9_]*)?$/, 'A project key has only letters, digits and underscores'),
    boardId: z.number().int().positive().nullable(),
    teamField: z.string().trim().max(100),
    teamValue: z.string().trim().max(100),
    issueTypes: listSchema.min(1, 'Add at least one issue type'),
    bugTypes: listSchema,
    storyPointsField: z
      .string()
      .trim()
      .regex(/^(customfield_\d+)?$/, 'Use a field id such as customfield_10002, or leave empty'),
    inProgressStatuses: listSchema.min(1, 'Add at least one in-progress status'),
    doneStatuses: listSchema.min(1, 'Add at least one done status'),
    sprintCloseTime: clockTimeSchema.or(z.literal('')),
  }),
  gitlab: z.object({
    projects: listSchema,
    environment: z.string().trim().min(1).max(100),
    ignoredReviewers: listSchema,
  }),
  pagerDuty: z.object({
    serviceIds: listSchema,
    urgency: z.enum(['all', 'high']),
    failureWindowHours: z.number().positive().max(168),
    incidents: z.enum(['all', 'prioritized']),
    /** With `prioritized`: the priority names that count. Empty means any priority. */
    priorities: listSchema,
  }),
});
export type TeamConfig = z.infer<typeof teamConfigSchema>;
export type Team = TeamConfig & { id: number };

export const teamInputSchema = z.object({
  id: z.number().int().positive().optional(),
  config: teamConfigSchema,
});
export type TeamInput = z.infer<typeof teamInputSchema>;

export const sourceSchema = z.enum(['jira', 'gitlab', 'pagerduty']);

export const connectionInputSchema = z.object({
  source: sourceSchema,
  baseUrl: z.string().trim().min(1, 'Enter the server address').max(500),
  token: z.string().trim().max(4000).optional(),
});
export type ConnectionInput = z.infer<typeof connectionInputSchema>;

export const granularitySchema = z.enum(['auto', 'day', 'week', 'month', 'sprint']);
export type Granularity = z.infer<typeof granularitySchema>;

export const metricIdSchema = z.enum(METRIC_IDS);

/** One of the team's issue types; empty means all of them. */
const ticketTypeSchema = z.string().max(100).nullish();

export const dateRangeQuerySchema = z
  .object({ teamId: z.number().int().positive(), from: isoDateSchema, to: isoDateSchema, ticketType: ticketTypeSchema })
  .refine((value) => value.from <= value.to, { message: 'The start date must not be after the end date' });
export type DateRangeQuery = z.infer<typeof dateRangeQuerySchema>;

export const metricsQuerySchema = z
  .object({
    teamId: z.number().int().positive(),
    from: isoDateSchema,
    to: isoDateSchema,
    granularity: granularitySchema,
    metrics: z.array(metricIdSchema).max(METRIC_IDS.length),
    ticketType: ticketTypeSchema,
  })
  .refine((value) => value.from <= value.to, { message: 'The start date must not be after the end date' })
  .refine((value) => Number(value.to.slice(0, 4)) - Number(value.from.slice(0, 4)) <= 10, {
    message: 'Choose a range of ten years or less',
  });
export type MetricsQuery = z.infer<typeof metricsQuerySchema>;

export const rangeSchema = z.object({
  preset: z.enum(['14d', '30d', '90d', '6m', '12m', 'custom']),
  from: isoDateSchema.optional(),
  to: isoDateSchema.optional(),
});
export type DateRange = z.infer<typeof rangeSchema>;

export const widgetSchema = z.object({
  metric: metricIdSchema,
  x: z.number().int().min(0),
  y: z.number().int().min(0),
  w: z.number().int().min(1).max(12),
  h: z.number().int().min(1).max(40),
});
export type Widget = z.infer<typeof widgetSchema>;

export const dashboardStateSchema = z.object({
  widgets: z
    .array(widgetSchema)
    .max(METRIC_IDS.length)
    .refine((widgets) => new Set(widgets.map((w) => w.metric)).size === widgets.length, 'Duplicate widget'),
  range: rangeSchema,
  granularity: granularitySchema,
  ticketType: ticketTypeSchema,
});
export type DashboardState = z.infer<typeof dashboardStateSchema>;
