-- Migration 0013: Advanced Admin Controls (Pins, Expiry, Thread Locks, Flag Store)

ALTER TABLE board_announcements ADD COLUMN is_pinned INTEGER NOT NULL DEFAULT 0;
ALTER TABLE board_announcements ADD COLUMN expires_at TEXT;

ALTER TABLE forum_threads ADD COLUMN is_pinned INTEGER NOT NULL DEFAULT 0;
ALTER TABLE forum_threads ADD COLUMN is_locked INTEGER NOT NULL DEFAULT 0;
ALTER TABLE forum_threads ADD COLUMN is_hidden INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS platform_controls (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  updated_by TEXT,
  updated_at TEXT NOT NULL
);

INSERT OR IGNORE INTO platform_controls (key, value, description, updated_at) VALUES
  ('maintenance_mode', 'false', 'Put public platform into read-only maintenance mode', datetime('now')),
  ('allow_signups', 'true', 'Allow new user registrations via Google OAuth or password', datetime('now')),
  ('allow_submissions', 'true', 'Allow users to publish or update projects', datetime('now')),
  ('allow_reviews', 'true', 'Allow users to post project reviews', datetime('now')),
  ('allow_forums', 'true', 'Allow users to create new forum discussions', datetime('now'));