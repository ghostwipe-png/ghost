CREATE TABLE IF NOT EXISTS reviews (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_version_id TEXT REFERENCES project_versions(id) ON DELETE SET NULL,
  rating_usefulness INTEGER NOT NULL CHECK (rating_usefulness BETWEEN 1 AND 5),
  rating_code_quality INTEGER NOT NULL CHECK (rating_code_quality BETWEEN 1 AND 5),
  rating_docs INTEGER NOT NULL CHECK (rating_docs BETWEEN 1 AND 5),
  rating_support INTEGER NOT NULL CHECK (rating_support BETWEEN 1 AND 5),
  overall REAL NOT NULL CHECK (overall >= 1.0 AND overall <= 5.0),
  body TEXT NOT NULL CHECK (length(trim(body)) > 0 AND length(body) <= 10000),
  helpful_count INTEGER NOT NULL DEFAULT 0 CHECK (helpful_count >= 0),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(project_id, author_id)
);

CREATE INDEX IF NOT EXISTS idx_reviews_project_id ON reviews(project_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reviews_author_id ON reviews(author_id);
CREATE INDEX IF NOT EXISTS idx_reviews_version_id ON reviews(project_version_id);
CREATE INDEX IF NOT EXISTS idx_reviews_helpful ON reviews(project_id, helpful_count DESC, id DESC);

CREATE TABLE IF NOT EXISTS review_replies (
  id TEXT PRIMARY KEY NOT NULL,
  review_id TEXT NOT NULL UNIQUE REFERENCES reviews(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (length(trim(body)) > 0 AND length(body) <= 5000),
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_review_replies_author_id ON review_replies(author_id);

CREATE TABLE IF NOT EXISTS review_helpful_votes (
  id TEXT PRIMARY KEY NOT NULL,
  review_id TEXT NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  UNIQUE(review_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_review_helpful_votes_review_id ON review_helpful_votes(review_id);
CREATE INDEX IF NOT EXISTS idx_review_helpful_votes_user_id ON review_helpful_votes(user_id);