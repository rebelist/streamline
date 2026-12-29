/**
 * Schema history, oldest first. Never edit a released migration; add a new one.
 * Timestamps are epoch milliseconds.
 */
export const MIGRATIONS: readonly string[] = [
  `
  CREATE TABLE settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE secrets (
    name       TEXT PRIMARY KEY,
    ciphertext BLOB NOT NULL
  );

  CREATE TABLE teams (
    id     INTEGER PRIMARY KEY AUTOINCREMENT,
    config TEXT NOT NULL
  );

  CREATE TABLE tickets (
    team_id          INTEGER NOT NULL REFERENCES teams (id) ON DELETE CASCADE,
    key              TEXT NOT NULL,
    summary          TEXT NOT NULL,
    type             TEXT NOT NULL,
    status           TEXT NOT NULL,
    story_points     REAL,
    labels           TEXT NOT NULL,
    created_at       INTEGER NOT NULL,
    updated_at       INTEGER NOT NULL,
    transitions      TEXT NOT NULL,
    sprint_additions TEXT NOT NULL,
    PRIMARY KEY (team_id, key)
  );

  CREATE TABLE sprints (
    team_id      INTEGER NOT NULL REFERENCES teams (id) ON DELETE CASCADE,
    id           INTEGER NOT NULL,
    name         TEXT NOT NULL,
    goal         TEXT NOT NULL,
    state        TEXT NOT NULL,
    started_at   INTEGER,
    ends_at      INTEGER,
    completed_at INTEGER,
    finalized    INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (team_id, id)
  );

  CREATE TABLE sprint_members (
    team_id    INTEGER NOT NULL,
    sprint_id  INTEGER NOT NULL,
    ticket_key TEXT NOT NULL,
    PRIMARY KEY (team_id, sprint_id, ticket_key),
    FOREIGN KEY (team_id, sprint_id) REFERENCES sprints (team_id, id) ON DELETE CASCADE
  );

  CREATE TABLE deployments (
    team_id     INTEGER NOT NULL REFERENCES teams (id) ON DELETE CASCADE,
    project_id  TEXT NOT NULL,
    id          INTEGER NOT NULL,
    environment TEXT NOT NULL,
    status      TEXT NOT NULL,
    ref         TEXT NOT NULL,
    finished_at INTEGER NOT NULL,
    url         TEXT,
    PRIMARY KEY (team_id, project_id, id)
  );

  CREATE TABLE merge_requests (
    team_id         INTEGER NOT NULL REFERENCES teams (id) ON DELETE CASCADE,
    project_id      TEXT NOT NULL,
    iid             INTEGER NOT NULL,
    title           TEXT NOT NULL,
    author          TEXT NOT NULL,
    state           TEXT NOT NULL,
    draft           INTEGER NOT NULL,
    created_at      INTEGER NOT NULL,
    updated_at      INTEGER NOT NULL,
    ready_at        INTEGER NOT NULL,
    first_review_at INTEGER,
    merged_at       INTEGER,
    url             TEXT,
    PRIMARY KEY (team_id, project_id, iid)
  );

  CREATE TABLE incidents (
    team_id     INTEGER NOT NULL REFERENCES teams (id) ON DELETE CASCADE,
    id          TEXT NOT NULL,
    number      INTEGER NOT NULL,
    title       TEXT NOT NULL,
    service_id  TEXT NOT NULL,
    urgency     TEXT NOT NULL,
    status      TEXT NOT NULL,
    created_at  INTEGER NOT NULL,
    resolved_at INTEGER,
    url         TEXT,
    PRIMARY KEY (team_id, id)
  );

  CREATE TABLE sync_state (
    team_id      INTEGER NOT NULL REFERENCES teams (id) ON DELETE CASCADE,
    resource     TEXT NOT NULL,
    synced_until INTEGER NOT NULL,
    history_from INTEGER NOT NULL,
    PRIMARY KEY (team_id, resource)
  );
  `,
  `
  ALTER TABLE incidents ADD COLUMN priority TEXT;
  ALTER TABLE merge_requests ADD COLUMN first_commit_at INTEGER;

  -- Priorities were not stored before, so the next sync reads the incidents once more.
  UPDATE sync_state SET synced_until = history_from WHERE resource = 'pagerduty:incidents';
  `,
  `
  ALTER TABLE merge_requests ADD COLUMN changed_lines INTEGER;

  -- The metrics based on an AI label were replaced, so labels are no longer stored.
  ALTER TABLE tickets DROP COLUMN labels;
  UPDATE teams SET config = json_remove(config, '$.jira.aiLabel');

  -- Saved dashboards keep their layout: the new metrics take the places of the old ones.
  UPDATE settings SET value = replace(replace(value, '"aiWorkRate"', '"mergeRequestSize"'), '"aiCycleTime"', '"reworkRate"')
    WHERE key LIKE 'dashboard:%';
  UPDATE settings
    SET value = json_insert(value, '$.widgets[#]', json_object('metric', 'reviewTurnaround', 'x', 0, 'y', 1000, 'w', 4, 'h', 8))
    WHERE key LIKE 'dashboard:%' AND value LIKE '%"mergeRequestSize"%' AND value NOT LIKE '%"reviewTurnaround"%';
  `,
];
