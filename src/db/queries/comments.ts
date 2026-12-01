import type { D1Database } from "@cloudflare/workers-types";
import type { CommentRecord } from "../../types/models";
import { executeStmt, prep, queryMany, queryOne } from "../client";
import { runBatch } from "../transactions";

export interface CommentWithAuthor extends CommentRecord {
  author_username: string;
  author_display_name: string;
}

export async function listCommentsByProject(
  db: D1Database,
  projectId: string
): Promise<CommentWithAuthor[]> {
  return queryMany<CommentWithAuthor>(
    db,
    `SELECT c.*, u.username AS author_username, u.display_name AS author_display_name
     FROM comments c
     JOIN users u ON u.id = c.author_id
     WHERE c.project_id = ?
     ORDER BY c.created_at ASC`,
    [projectId]
  );
}

export async function findCommentById(
  db: D1Database,
  commentId: string
): Promise<CommentRecord | null> {
  return queryOne<CommentRecord>(db, "SELECT * FROM comments WHERE id = ?", [commentId]);
}

export async function createCommentWithCount(
  db: D1Database,
  input: {
    id: string;
    projectId: string;
    authorId: string;
    parentId: string | null;
    body: string;
    now: string;
  }
): Promise<void> {
  await runBatch(db, [
    prep(
      db,
      `INSERT INTO comments (id, project_id, author_id, parent_id, body, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [input.id, input.projectId, input.authorId, input.parentId, input.body, input.now]
    ),
    prep(db, "UPDATE projects SET comment_count = comment_count + 1 WHERE id = ?", [
      input.projectId
    ])
  ]);
}

export async function updateCommentBody(
  db: D1Database,
  commentId: string,
  body: string,
  now: string
): Promise<void> {
  await executeStmt(
    db,
    "UPDATE comments SET body = ?, edited_at = ? WHERE id = ? AND deleted_at IS NULL",
    [body, now, commentId]
  );
}

export async function softDeleteCommentWithCount(
  db: D1Database,
  commentId: string,
  projectId: string,
  now: string
): Promise<void> {
  await runBatch(db, [
    prep(db, "UPDATE comments SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL", [
      now,
      commentId
    ]),
    prep(
      db,
      "UPDATE projects SET comment_count = CASE WHEN comment_count > 0 THEN comment_count - 1 ELSE 0 END WHERE id = ?",
      [projectId]
    )
  ]);
}
