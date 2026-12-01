import type { D1Database } from "@cloudflare/workers-types";
import { executeStmt, queryMany, queryOne } from "../client";
import type { ProjectWithOwner } from "./projects";

export async function isBookmarked(
  db: D1Database,
  userId: string,
  projectId: string
): Promise<boolean> {
  const row = await queryOne<{ id: string }>(
    db,
    "SELECT id FROM bookmarks WHERE user_id = ? AND project_id = ?",
    [userId, projectId]
  );
  return Boolean(row);
}

export async function toggleBookmark(
  db: D1Database,
  input: { id: string; userId: string; projectId: string; now: string }
): Promise<{ bookmarked: boolean }> {
  const existing = await queryOne<{ id: string }>(
    db,
    "SELECT id FROM bookmarks WHERE user_id = ? AND project_id = ?",
    [input.userId, input.projectId]
  );
  if (existing) {
    await executeStmt(db, "DELETE FROM bookmarks WHERE user_id = ? AND project_id = ?", [
      input.userId,
      input.projectId
    ]);
    return { bookmarked: false };
  }
  await executeStmt(
    db,
    "INSERT INTO bookmarks (id, user_id, project_id, created_at) VALUES (?, ?, ?, ?)",
    [input.id, input.userId, input.projectId, input.now]
  );
  return { bookmarked: true };
}

export async function listBookmarkedProjects(
  db: D1Database,
  userId: string
): Promise<ProjectWithOwner[]> {
  return queryMany<ProjectWithOwner>(
    db,
    `SELECT p.*, u.username AS owner_username, u.display_name AS owner_display_name
     FROM bookmarks b
     JOIN projects p ON p.id = b.project_id
     JOIN users u ON u.id = p.owner_user_id
     WHERE b.user_id = ? AND p.deleted_at IS NULL AND u.deleted_at IS NULL
     ORDER BY b.created_at DESC`,
    [userId]
  );
}
