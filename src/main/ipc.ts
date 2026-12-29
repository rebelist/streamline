import { z } from 'zod';
import { channelFor, type IpcResponse, REQUEST_NAMES, type RequestName, type StreamlineRequests } from '../shared/ipc';
import {
  connectionInputSchema,
  dashboardStateSchema,
  dateRangeQuerySchema,
  generalSettingsSchema,
  metricsQuerySchema,
  sourceSchema,
  teamInputSchema,
} from '../shared/schemas';

const id = z.number().int().positive();

/** The arguments each request accepts. Nothing from the renderer is trusted until it passes these. */
const ARGUMENTS = {
  getState: z.tuple([]),
  getSettings: z.tuple([]),
  saveGeneralSettings: z.tuple([generalSettingsSchema]),
  saveConnection: z.tuple([connectionInputSchema]),
  removeConnection: z.tuple([sourceSchema]),
  testConnection: z.tuple([connectionInputSchema]),
  saveTeam: z.tuple([teamInputSchema]),
  deleteTeam: z.tuple([id]),
  queryMetrics: z.tuple([metricsQuerySchema]),
  checkTickets: z.tuple([dateRangeQuerySchema]),
  listSprints: z.tuple([id]),
  getSprint: z.tuple([id, z.number().int()]),
  getDashboard: z.tuple([id]),
  saveDashboard: z.tuple([id, dashboardStateSchema]),
  sync: z.tuple([id.optional()]),
  setDemoMode: z.tuple([z.boolean()]),
  resetData: z.tuple([z.boolean()]),
  openExternal: z.tuple([z.url({ protocol: /^https$/ })]),
} satisfies Record<RequestName, z.ZodType>;

/** Validates a request and turns any failure into a message the interface can show. */
export async function handleRequest(
  requests: StreamlineRequests,
  name: RequestName,
  args: unknown[],
): Promise<IpcResponse<unknown>> {
  try {
    // Optional trailing arguments arrive as missing entries.
    const expected = ARGUMENTS[name].def.items.length;
    const padded = Array.from({ length: Math.max(expected, args.length) }, (_, index) => args[index]);
    const parsed = ARGUMENTS[name].safeParse(padded);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid request.' };
    }
    const handler = requests[name].bind(requests) as (...values: unknown[]) => Promise<unknown>;
    return { ok: true, data: await handler(...(parsed.data as unknown[])) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

export interface IpcRegistrar {
  handle(channel: string, listener: (event: { senderFrame: { url: string } | null }, ...args: unknown[]) => unknown): void;
}

export function registerIpc(
  ipc: IpcRegistrar,
  requests: StreamlineRequests,
  isTrustedSender: (url: string) => boolean,
): void {
  for (const name of REQUEST_NAMES) {
    ipc.handle(channelFor(name), (event, ...args) => {
      if (!event.senderFrame || !isTrustedSender(event.senderFrame.url)) {
        return { ok: false, error: 'Request refused.' };
      }
      return handleRequest(requests, name, args);
    });
  }
}
