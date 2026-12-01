import type { D1Database } from "@cloudflare/workers-types";
import { queryOne } from "../client";
import { prep } from "../client";
import { runBatch } from "../transactions";

export async function hasUserLikedProject(
  db: D1Database,
  projectId: string,
  userId: string
): Promise<boolean> {
  const row = await queryOne<{ id: string }>(
    db,
    "SELECT id FROM likes WHERE project_id = ? AND user_id = ?",
    [projectId, userId]
  );
  return Boolean(row);
}

export async function toggleProjectLike(
  db: D1Database,
  input: { likeId: string; projectId: string; userId: string; now: string }
): Promise<{ liked: boolean; likeCount: number }> {
  const existing = await queryOne<{ id: string }>(
    db,
    "SELECT id FROM likes WHERE project_id = ? AND user_id = ?",
    [input.projectId, input.userId]
  );

  if (existing) {
    await runBatch(db, [
      prep(db, "DELETE FROM likes WHERE project_id = ? AND user_id = ?", [
        input.projectId,
        input.userId
      ]),
      prep(
        db,
        "UPDATE projects SET like_count = CASE WHEN like_count > 0 THEN like_count - 1 ELSE 0 END WHERE id = ?",
        [input.projectId]
      )
    ]);
  } else {
    await runBatch(db, [
      prep(db, "INSERT INTO likes (id, project_id, user_id, created_at) VALUES (?, ?, ?, ?)", [
        input.likeId,
        input.projectId,
        input.userId,
        input.now
      ]),
      prep(db, "UPDATE projects SET like_count = like_count + 1 WHERE id = ?", [input.projectId])
    ]);
  }

  const proj = await queryOne<{ like_count: number }>(
    db,
    "SELECT like_count FROM projects WHERE id = ?",
    [input.projectId]
  );
  return {
    liked: !existing,
    likeCount: proj?.like_count ?? 0
  };
}
