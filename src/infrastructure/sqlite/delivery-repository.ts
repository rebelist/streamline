import type { Deployment, Incident, MergeRequest } from '../../domain/entities';
import type { DeliveryRepository } from '../../domain/repositories';
import type { Db } from './database';

const DEPLOYMENT_COLUMNS = `project_id AS projectId, id, environment, status, ref, finished_at AS finishedAt, url`;

const MERGE_REQUEST_COLUMNS = `project_id AS projectId, iid, title, author, state, draft, created_at AS createdAt,
  updated_at AS updatedAt, ready_at AS readyAt, first_review_at AS firstReviewAt, merged_at AS mergedAt, first_commit_at AS firstCommitAt,
  changed_lines AS changedLines, url`;

const INCIDENT_COLUMNS = `id, number, title, service_id AS serviceId, urgency, priority, status,
  created_at AS createdAt, resolved_at AS resolvedAt, url`;

type MergeRequestRow = Omit<MergeRequest, 'draft'> & { draft: number };

const toMergeRequest = (row: MergeRequestRow): MergeRequest => ({ ...row, draft: row.draft === 1 });

export class SqliteDeliveryRepository implements DeliveryRepository {
  constructor(private readonly db: Db) {}

  upsertDeployments(teamId: number, deployments: Deployment[]): void {
    const statement = this.db.prepare(`
      INSERT OR REPLACE INTO deployments (team_id, project_id, id, environment, status, ref, finished_at, url)
      VALUES (@teamId, @projectId, @id, @environment, @status, @ref, @finishedAt, @url)
    `);
    this.db.transaction(() => {
      for (const deployment of deployments) {
        statement.run({ ...deployment, teamId });
      }
    })();
  }

  listDeployments(teamId: number): Deployment[] {
    return this.db
      .prepare<[number], Deployment>(`SELECT ${DEPLOYMENT_COLUMNS} FROM deployments WHERE team_id = ?`)
      .all(teamId);
  }

  upsertMergeRequests(teamId: number, mergeRequests: MergeRequest[]): void {
    const statement = this.db.prepare(`
      INSERT OR REPLACE INTO merge_requests (team_id, project_id, iid, title, author, state, draft, created_at,
        updated_at, ready_at, first_review_at, merged_at, first_commit_at, changed_lines, url)
      VALUES (@teamId, @projectId, @iid, @title, @author, @state, @draft, @createdAt, @updatedAt, @readyAt,
        @firstReviewAt, @mergedAt, @firstCommitAt, @changedLines, @url)
    `);
    this.db.transaction(() => {
      for (const mergeRequest of mergeRequests) {
        statement.run({ ...mergeRequest, draft: mergeRequest.draft ? 1 : 0, teamId });
      }
    })();
  }

  listMergeRequests(teamId: number): MergeRequest[] {
    return this.db
      .prepare<[number], MergeRequestRow>(`SELECT ${MERGE_REQUEST_COLUMNS} FROM merge_requests WHERE team_id = ?`)
      .all(teamId)
      .map(toMergeRequest);
  }

  findMergeRequest(teamId: number, projectId: string, iid: number): MergeRequest | null {
    const row = this.db
      .prepare<[number, string, number], MergeRequestRow>(
        `SELECT ${MERGE_REQUEST_COLUMNS} FROM merge_requests WHERE team_id = ? AND project_id = ? AND iid = ?`,
      )
      .get(teamId, projectId, iid);
    return row ? toMergeRequest(row) : null;
  }

  upsertIncidents(teamId: number, incidents: Incident[]): void {
    const statement = this.db.prepare(`
      INSERT OR REPLACE INTO incidents (team_id, id, number, title, service_id, urgency, priority, status, created_at,
        resolved_at, url)
      VALUES (@teamId, @id, @number, @title, @serviceId, @urgency, @priority, @status, @createdAt, @resolvedAt, @url)
    `);
    this.db.transaction(() => {
      for (const incident of incidents) {
        statement.run({ ...incident, teamId });
      }
    })();
  }

  listIncidents(teamId: number): Incident[] {
    return this.db
      .prepare<[number], Incident>(`SELECT ${INCIDENT_COLUMNS} FROM incidents WHERE team_id = ?`)
      .all(teamId);
  }
}
