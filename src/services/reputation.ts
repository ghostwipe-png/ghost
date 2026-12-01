import type { D1Database } from "@cloudflare/workers-types";
import { executeStmt, queryMany, queryOne } from "../db/client";
import { listAllActiveUsersForMaintenance } from "../db/queries/users";
import { randomUuid } from "../lib/crypto";
import { nowIso } from "../lib/time";

export async function recomputeReputationsAndBadges(db: D1Database): Promise<number> {
  const users = await listAllActiveUsersForMaintenance(db);
  const now = nowIso();

  for (const u of users) {
    const revStats = await queryOne<{ avg_rec: number | null; helpful_sum: number | null }>(
      db,
      `SELECT COALESCE(AVG(r.overall), 0) AS avg_rec,
              COALESCE(SUM(r.helpful_count), 0) AS helpful_sum
       FROM reviews r
       JOIN projects p ON p.id = r.project_id
       WHERE p.owner_user_id = ?`,
      [u.id]
    );
    const engStats = await queryOne<{ eng: number | null; pub_popular: number }>(
      db,
      `SELECT COALESCE(SUM(like_count + comment_count * 2 + review_count * 3), 0) AS eng,
              SUM(CASE WHEN status = 'published' AND visibility = 'public' AND like_count >= 5 THEN 1 ELSE 0 END) AS pub_popular
       FROM projects WHERE owner_user_id = ? AND deleted_at IS NULL`,
      [u.id]
    );

    const ageDays = Math.max(0, (Date.now() - Date.parse(u.created_at)) / 86400000);
    const reviewAvgReceived = revStats?.avg_rec ?? 0;
    const helpfulVotes = revStats?.helpful_sum ?? 0;
    const engagement = engStats?.eng ?? 0;

    const score = Number(
      (
        0.4 * reviewAvgReceived +
        0.3 * Math.min(50, helpfulVotes) * 0.1 +
        0.2 * Math.min(100, engagement) * 0.05 +
        0.1 * Math.min(365, ageDays) * (5 / 365)
      ).toFixed(2)
    );

    await executeStmt(db, "UPDATE users SET reputation = ?, updated_at = ? WHERE id = ?", [
      score,
      now,
      u.id
    ]);

    if ((engStats?.pub_popular ?? 0) >= 10) {
      await executeStmt(
        db,
        "INSERT OR IGNORE INTO user_badges (id, user_id, badge_type, granted_at) VALUES (?, ?, 'prolific_builder', ?)",
        [randomUuid(), u.id, now]
      );
    }
  }

  // Top 1% helpful votes badge
  const topReviewers = await queryMany<{ author_id: string }>(
    db,
    `SELECT author_id, SUM(helpful_count) AS h
     FROM reviews GROUP BY author_id HAVING h >= 5 ORDER BY h DESC LIMIT 5`
  );
  for (const tr of topReviewers) {
    await executeStmt(
      db,
      "INSERT OR IGNORE INTO user_badges (id, user_id, badge_type, granted_at) VALUES (?, ?, 'top_reviewer', ?)",
      [randomUuid(), tr.author_id, now]
    );
  }

  return users.length;
}
