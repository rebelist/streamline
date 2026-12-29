import type { TeamRepository } from '../../domain/repositories';
import type { Team, TeamConfig } from '../../shared/schemas';
import { defaultTeamConfig } from '../../shared/team-defaults';
import type { Db } from './database';

interface Row {
  id: number;
  config: string;
}

/** Fills in options added in later versions, so older rows keep working. */
function toTeam(row: Row): Team {
  const stored = JSON.parse(row.config) as TeamConfig;
  const defaults = defaultTeamConfig();
  return {
    id: row.id,
    name: stored.name,
    jira: { ...defaults.jira, ...stored.jira },
    gitlab: { ...defaults.gitlab, ...stored.gitlab },
    pagerDuty: { ...defaults.pagerDuty, ...stored.pagerDuty },
  };
}

export class SqliteTeamRepository implements TeamRepository {
  constructor(private readonly db: Db) {}

  list(): Team[] {
    const rows = this.db.prepare<[], Row>('SELECT id, config FROM teams ORDER BY id').all();
    return rows.map(toTeam);
  }

  find(id: number): Team | null {
    const row = this.db.prepare<[number], Row>('SELECT id, config FROM teams WHERE id = ?').get(id);
    return row ? toTeam(row) : null;
  }

  insert(config: TeamConfig): Team {
    const result = this.db.prepare('INSERT INTO teams (config) VALUES (?)').run(JSON.stringify(config));
    return { ...config, id: Number(result.lastInsertRowid) };
  }

  update(id: number, config: TeamConfig): Team {
    const result = this.db.prepare('UPDATE teams SET config = ? WHERE id = ?').run(JSON.stringify(config), id);
    if (result.changes === 0) {
      throw new Error('That team no longer exists.');
    }
    return { ...config, id };
  }

  delete(id: number): void {
    this.db.prepare('DELETE FROM teams WHERE id = ?').run(id);
  }
}
