-- Migration 0011: Root Super Admin & Google OAuth Admin Lock
ALTER TABLE users ADD COLUMN auth_provider TEXT NOT NULL DEFAULT 'password';
ALTER TABLE users ADD COLUMN admin_granted_by TEXT;

CREATE INDEX IF NOT EXISTS idx_users_email_lower ON users(lower(email));