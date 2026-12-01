CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY NOT NULL,
  owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  team_id TEXT,
  slug TEXT NOT NULL CHECK (length(slug) BETWEEN 2 AND 80),
  title TEXT NOT NULL CHECK (length(trim(title)) > 0 AND length(title) <= 140),
  tagline TEXT NOT NULL CHECK (length(trim(tagline)) > 0 AND length(tagline) <= 140),
  description TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 50000),
  tech_tags_json TEXT NOT NULL DEFAULT '[]',
  category TEXT NOT NULL DEFAULT 'general' CHECK (length(category) BETWEEN 2 AND 50),
  cover_image_url TEXT,
  gallery_images_json TEXT NOT NULL DEFAULT '[]',
  demo_url TEXT,
  repo_url TEXT,
  visibility TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'private')),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  donation_url TEXT,
  version TEXT NOT NULL DEFAULT '0.1.0',
  rank_score REAL NOT NULL DEFAULT 0.0,
  like_count INTEGER NOT NULL DEFAULT 0 CHECK (like_count >= 0),
  comment_count INTEGER NOT NULL DEFAULT 0 CHECK (comment_count >= 0),
  review_count INTEGER NOT NULL DEFAULT 0 CHECK (review_count >= 0),
  avg_overall REAL NOT NULL DEFAULT 0.0 CHECK (avg_overall >= 0.0 AND avg_overall <= 5.0),
  avg_usefulness REAL NOT NULL DEFAULT 0.0 CHECK (avg_usefulness >= 0.0 AND avg_usefulness <= 5.0),
  avg_code_quality REAL NOT NULL DEFAULT 0.0 CHECK (avg_code_quality >= 0.0 AND avg_code_quality <= 5.0),
  avg_docs REAL NOT NULL DEFAULT 0.0 CHECK (avg_docs >= 0.0 AND avg_docs <= 5.0),
  avg_support REAL NOT NULL DEFAULT 0.0 CHECK (avg_support >= 0.0 AND avg_support <= 5.0),
  view_count INTEGER NOT NULL DEFAULT 0 CHECK (view_count >= 0),
  published_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  UNIQUE(owner_user_id, slug)
);

CREATE INDEX IF NOT EXISTS idx_projects_owner_user_id ON projects(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_projects_team_id ON projects(team_id);
CREATE INDEX IF NOT EXISTS idx_projects_visibility_status_deleted ON projects(visibility, status, deleted_at);
CREATE INDEX IF NOT EXISTS idx_projects_rank_id ON projects(rank_score DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_projects_created_id ON projects(created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_projects_rating_id ON projects(avg_overall DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_projects_discussed_id ON projects(comment_count DESC, review_count DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_projects_category ON projects(category);
CREATE INDEX IF NOT EXISTS idx_projects_deleted_at ON projects(deleted_at);

CREATE TABLE IF NOT EXISTS project_versions (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  version TEXT NOT NULL,
  changelog TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_project_versions_project_id ON project_versions(project_id, created_at DESC);

CREATE TABLE IF NOT EXISTS donation_clicks (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  ip_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_donation_clicks_project_id ON donation_clicks(project_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_donation_clicks_user_id ON donation_clicks(user_id);

CREATE TABLE IF NOT EXISTS project_views (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  viewer_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_project_views_project_id ON project_views(project_id, created_at DESC);

CREATE TABLE IF NOT EXISTS project_views_daily (
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  day_utc TEXT NOT NULL,
  views INTEGER NOT NULL DEFAULT 0 CHECK (views >= 0),
  unique_viewers INTEGER NOT NULL DEFAULT 0 CHECK (unique_viewers >= 0),
  PRIMARY KEY (project_id, day_utc)
);