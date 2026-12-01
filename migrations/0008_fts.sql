CREATE VIRTUAL TABLE IF NOT EXISTS projects_fts USING fts5(
  project_id UNINDEXED,
  title,
  tagline,
  description,
  tech_tags,
  content='projects',
  content_rowid='rowid'
);

CREATE TRIGGER IF NOT EXISTS projects_fts_ai AFTER INSERT ON projects
WHEN NEW.visibility = 'public' AND NEW.status = 'published' AND NEW.deleted_at IS NULL
BEGIN
  INSERT INTO projects_fts (rowid, project_id, title, tagline, description, tech_tags)
  VALUES (NEW.rowid, NEW.id, NEW.title, NEW.tagline, NEW.description, NEW.tech_tags_json);
END;

CREATE TRIGGER IF NOT EXISTS projects_fts_ad AFTER DELETE ON projects
BEGIN
  INSERT INTO projects_fts (projects_fts, rowid, project_id, title, tagline, description, tech_tags)
  VALUES ('delete', OLD.rowid, OLD.id, OLD.title, OLD.tagline, OLD.description, OLD.tech_tags_json);
END;

CREATE TRIGGER IF NOT EXISTS projects_fts_au AFTER UPDATE ON projects
BEGIN
  INSERT INTO projects_fts (projects_fts, rowid, project_id, title, tagline, description, tech_tags)
  VALUES ('delete', OLD.rowid, OLD.id, OLD.title, OLD.tagline, OLD.description, OLD.tech_tags_json);
  INSERT INTO projects_fts (rowid, project_id, title, tagline, description, tech_tags)
  SELECT NEW.rowid, NEW.id, NEW.title, NEW.tagline, NEW.description, NEW.tech_tags_json
  WHERE NEW.visibility = 'public' AND NEW.status = 'published' AND NEW.deleted_at IS NULL;
END;