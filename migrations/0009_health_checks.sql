-- v2: Live project status dashboard & uptime checks
CREATE TABLE IF NOT EXISTS health_check_monitors (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT 'Primary',
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_health_monitors_project_id ON health_check_monitors(project_id);

CREATE TABLE IF NOT EXISTS health_checks (
  id TEXT PRIMARY KEY NOT NULL,
  monitor_id TEXT NOT NULL REFERENCES health_check_monitors(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  ok INTEGER NOT NULL CHECK (ok IN (0, 1)),
  status_code INTEGER,
  latency_ms INTEGER NOT NULL DEFAULT 0 CHECK (latency_ms >= 0),
  error_message TEXT,
  checked_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_health_checks_project_checked ON health_checks(project_id, checked_at DESC);
CREATE INDEX IF NOT EXISTS idx_health_checks_monitor_checked ON health_checks(monitor_id, checked_at DESC);