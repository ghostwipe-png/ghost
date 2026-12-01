import type { D1Database } from "@cloudflare/workers-types";
import { executeStmt, queryOne } from "../client";

export async function isFollowingUser(
  db: D1Database,
  followerId: string,
  followingId: string
): Promise<boolean> {
  const row = await queryOne<{ id: string }>(
    db,
    "SELECT id FROM follows WHERE follower_id = ? AND following_id = ?",
    [followerId, followingId]
  );
  return Boolean(row);
}

export async function getFollowCounts(
  db: D1Database,
  userId: string
): Promise<{ followers: number; following: number }> {
  const followersRow = await queryOne<{ cnt: number }>(
    db,
    "SELECT COUNT(*) AS cnt FROM follows WHERE following_id = ?",
    [userId]
  );
  const followingRow = await queryOne<{ cnt: number }>(
    db,
    "SELECT COUNT(*) AS cnt FROM follows WHERE follower_id = ?",
    [userId]
  );
  return {
    followers: followersRow?.cnt ?? 0,
    following: followingRow?.cnt ?? 0
  };
}

export async function toggleFollowUser(
  db: D1Database,
  input: { id: string; followerId: string; followingId: string; now: string }
): Promise<{ following: boolean; followers: number }> {
  const existing = await queryOne<{ id: string }>(
    db,
    "SELECT id FROM follows WHERE follower_id = ? AND following_id = ?",
    [input.followerId, input.followingId]
  );
  if (existing) {
    await executeStmt(db, "DELETE FROM follows WHERE follower_id = ? AND following_id = ?", [
      input.followerId,
      input.followingId
    ]);
  } else {
    await executeStmt(
      db,
      "INSERT INTO follows (id, follower_id, following_id, created_at) VALUES (?, ?, ?, ?)",
      [input.id, input.followerId, input.followingId, input.now]
    );
  }
  const counts = await getFollowCounts(db, input.followingId);
  return { following: !existing, followers: counts.followers };
}
