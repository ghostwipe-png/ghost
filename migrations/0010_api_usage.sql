-- v2: Usage-metered API gateway proxy endpoints & daily call accounting
CREATE TABLE IF NOT EXISTS proxy_endpoints (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  endpoint_key TEXT NOT NULL CHECK (length(endpoint_key) BETWEEN 1 AND 64 AND endpoint_key GLOB '[a-z0-9_-]*'),
  upstream_url TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  created_at TEXT NOT NULL,
  UNIQUE(project_id, endpoint_key)
);

CREATE INDEX IF NOT EXISTS idx_proxy_endpoints_project_id ON proxy_endpoints(project_id);

CREATE TABLE IF NOT EXISTS api_usage (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  endpoint_key TEXT NOT NULL,
  caller_ip_hash TEXT NOT NULL,
  status_code INTEGER NOT NULL,
  latency_ms INTEGER NOT NULL DEFAULT 0 CHECK (latency_ms >= 0),
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_api_usage_project_created ON api_usage(project_id, created_at DESC);

CREATE TABLE IF NOT EXISTS api_usage_daily (
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  day_utc TEXT NOT NULL,
  call_count INTEGER NOT NULL DEFAULT 0 CHECK (call_count >= 0),
  error_count INTEGER NOT NULL DEFAULT 0 CHECK (error_count >= 0),
  avg_latency_ms REAL NOT NULL DEFAULT 0.0,
  PRIMARY KEY (project_id, day_utc)
);

CREATE TABLE IF NOT EXISTS auto_tip_intents (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  caller_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  donation_url TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT 'v2 dry-run intent',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_auto_tip_intents_project_id ON auto_tip_intents(project_id, created_at DESC);