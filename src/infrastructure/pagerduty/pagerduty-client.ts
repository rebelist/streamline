import type { PageHandler, PagerDutyClient } from '../../application/ports';
import type { Incident } from '../../domain/entities';
import type { HttpClient } from '../http/http-client';

const PAGE_SIZE = 100;
/** PagerDuty rejects date ranges longer than six months. */
const WINDOW_MS = 150 * 86_400_000;

interface PagerDutyIncident {
  id: string;
  incident_number: number;
  title: string;
  service: { id: string };
  urgency: string;
  priority?: { summary: string } | null;
  status: string;
  created_at: string;
  resolved_at?: string | null;
  last_status_change_at?: string;
  html_url?: string;
}

function toIncident(incident: PagerDutyIncident): Incident {
  const resolvedAt =
    incident.resolved_at ?? (incident.status === 'resolved' ? incident.last_status_change_at : undefined);
  return {
    id: incident.id,
    number: incident.incident_number,
    title: incident.title,
    serviceId: incident.service.id,
    urgency: incident.urgency,
    priority: incident.priority?.summary ?? null,
    status: incident.status,
    createdAt: Date.parse(incident.created_at),
    resolvedAt: resolvedAt ? Date.parse(resolvedAt) : null,
    url: incident.html_url ?? null,
  };
}

export class PagerDutyApiClient implements PagerDutyClient {
  constructor(private readonly http: HttpClient) {}

  async testConnection(): Promise<string> {
    // Works with both account keys and personal keys.
    await this.http.get('/abilities');
    return 'Connected to PagerDuty.';
  }

  async listIncidents(
    serviceIds: string[],
    since: number,
    until: number,
    onPage: PageHandler<Incident>,
  ): Promise<void> {
    for (let windowStart = since; windowStart < until; windowStart += WINDOW_MS) {
      for (let offset = 0; ; ) {
        const { data } = await this.http.get<{ incidents: PagerDutyIncident[]; more: boolean }>('/incidents', {
          'service_ids[]': serviceIds,
          since: new Date(windowStart).toISOString(),
          until: new Date(Math.min(windowStart + WINDOW_MS, until)).toISOString(),
          limit: PAGE_SIZE,
          offset,
        });
        await onPage(data.incidents.map(toIncident));
        offset += data.incidents.length;
        if (!data.more || data.incidents.length === 0) {
          break;
        }
      }
    }
  }
}
