import type { Sprint, SprintAddition, SprintMember, StatusChange, Ticket } from '../../domain/entities';
import type { WorkItemRepository } from '../../domain/repositories';
import type { Db } from './database';

interface TicketRow {
  key: string;
  summary: string;
  type: string;
  status: string;
  story_points: number | null;
  created_at: number;
  updated_at: number;
  transitions: string;
  sprint_additions: string;
}

interface SprintRow {
  id: number;
  name: string;
  goal: string;
  state: Sprint['state'];
  started_at: number | null;
  ends_at: number | null;
  completed_at: number | null;
}

export class SqliteWorkItemRepository implements WorkItemRepository {
  constructor(private readonly db: Db) {}

  upsertTickets(teamId: number, tickets: Ticket[]): void {
    const statement = this.db.prepare(`
      INSERT INTO tickets (team_id, key, summary, type, status, story_points, created_at, updated_at,
                           transitions, sprint_additions)
      VALUES (@teamId, @key, @summary, @type, @status, @storyPoints, @createdAt, @updatedAt,
              @transitions, @sprintAdditions)
      ON CONFLICT (team_id, key) DO UPDATE SET
        summary = excluded.summary, type = excluded.type, status = excluded.status,
        story_points = excluded.story_points, created_at = excluded.created_at,
        updated_at = excluded.updated_at, transitions = excluded.transitions,
        sprint_additions = excluded.sprint_additions
    `);
    this.db.transaction(() => {
      for (const ticket of tickets) {
        statement.run({
          ...ticket,
          teamId,
          transitions: JSON.stringify(ticket.transitions),
          sprintAdditions: JSON.stringify(ticket.sprintAdditions),
        });
      }
    })();
  }

  listTickets(teamId: number): Ticket[] {
    const rows = this.db.prepare<[number], TicketRow>('SELECT * FROM tickets WHERE team_id = ?').all(teamId);
    return rows.map((row) => ({
      key: row.key,
      summary: row.summary,
      type: row.type,
      status: row.status,
      storyPoints: row.story_points,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      transitions: JSON.parse(row.transitions) as StatusChange[],
      sprintAdditions: JSON.parse(row.sprint_additions) as SprintAddition[],
    }));
  }

  listTicketKeys(teamId: number): string[] {
    return this.db
      .prepare<[number], { key: string }>('SELECT key FROM tickets WHERE team_id = ?')
      .all(teamId)
      .map((row) => row.key);
  }

  deleteTickets(teamId: number, keys: string[]): void {
    const statement = this.db.prepare('DELETE FROM tickets WHERE team_id = ? AND key = ?');
    this.db.transaction(() => {
      for (const key of keys) {
        statement.run(teamId, key);
      }
    })();
  }

  upsertSprints(teamId: number, sprints: Sprint[]): void {
    const statement = this.db.prepare(`
      INSERT INTO sprints (team_id, id, name, goal, state, started_at, ends_at, completed_at)
      VALUES (@teamId, @id, @name, @goal, @state, @startedAt, @endsAt, @completedAt)
      ON CONFLICT (team_id, id) DO UPDATE SET
        name = excluded.name, goal = excluded.goal, state = excluded.state,
        started_at = excluded.started_at, ends_at = excluded.ends_at, completed_at = excluded.completed_at
    `);
    this.db.transaction(() => {
      for (const sprint of sprints) {
        statement.run({ ...sprint, teamId });
      }
    })();
  }

  listSprints(teamId: number): Sprint[] {
    const rows = this.db
      .prepare<[number], SprintRow>('SELECT * FROM sprints WHERE team_id = ? ORDER BY started_at, id')
      .all(teamId);
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      goal: row.goal,
      state: row.state,
      startedAt: row.started_at,
      endsAt: row.ends_at,
      completedAt: row.completed_at,
    }));
  }

  replaceSprintMembers(teamId: number, sprintId: number, ticketKeys: string[]): void {
    const remove = this.db.prepare('DELETE FROM sprint_members WHERE team_id = ? AND sprint_id = ?');
    const insert = this.db.prepare(
      'INSERT OR IGNORE INTO sprint_members (team_id, sprint_id, ticket_key) VALUES (?, ?, ?)',
    );
    this.db.transaction(() => {
      remove.run(teamId, sprintId);
      for (const key of ticketKeys) {
        insert.run(teamId, sprintId, key);
      }
    })();
  }

  listSprintMembers(teamId: number): SprintMember[] {
    return this.db
      .prepare<[number], SprintMember>(
        'SELECT sprint_id AS sprintId, ticket_key AS ticketKey FROM sprint_members WHERE team_id = ?',
      )
      .all(teamId);
  }

  finalizedSprintIds(teamId: number): Set<number> {
    const rows = this.db
      .prepare<[number], { id: number }>('SELECT id FROM sprints WHERE team_id = ? AND finalized = 1')
      .all(teamId);
    return new Set(rows.map((row) => row.id));
  }

  markSprintFinalized(teamId: number, sprintId: number): void {
    this.db.prepare('UPDATE sprints SET finalized = 1 WHERE team_id = ? AND id = ?').run(teamId, sprintId);
  }
}
