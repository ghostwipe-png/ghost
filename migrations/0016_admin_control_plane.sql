-- Immutable audit log for all privileged admin actions
CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT NOT NULL,
  actor_username TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  reason TEXT,
  before_json TEXT,
  after_json TEXT,
  ip_hash TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_created_at
  ON admin_audit_logs(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_admin_audit_actor
  ON admin_audit_logs(actor_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_admin_audit_target
  ON admin_audit_logs(target_type, target_id, created_at DESC);

-- Runtime platform controls & kill-switches
CREATE TABLE IF NOT EXISTS platform_controls (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO platform_controls (key, value_json, updated_by)
VALUES
  ('registrations_enabled', '{"enabled":true}', 'system'),
  ('publishing_enabled', '{"enabled":true}', 'system'),
  ('webhooks_enabled', '{"enabled":true}', 'system'),
  ('strict_rate_limits', '{"enabled":false}', 'system');