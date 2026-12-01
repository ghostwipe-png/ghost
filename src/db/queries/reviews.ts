import type { D1Database } from "@cloudflare/workers-types";
import type { ReviewRecord } from "../../types/models";
import { executeStmt, prep, queryMany, queryOne } from "../client";
import { runBatch } from "../transactions";

export interface ReviewWithAuthor extends ReviewRecord {
  author_username: string;
  author_display_name: string;
  reply_body?: string | null;
  reply_created_at?: string | null;
}

export async function listReviewsByProject(
  db: D1Database,
  projectId: string,
  sort: "newest" | "highest" | "lowest" | "helpful" = "newest"
): Promise<ReviewWithAuthor[]> {
  let orderBy = "r.created_at DESC";
  if (sort === "highest") orderBy = "r.overall DESC, r.created_at DESC";
  else if (sort === "lowest") orderBy = "r.overall ASC, r.created_at DESC";
  else if (sort === "helpful") orderBy = "r.helpful_count DESC, r.created_at DESC";

  return queryMany<ReviewWithAuthor>(
    db,
    `SELECT r.*, u.username AS author_username, u.display_name AS author_display_name,
            rr.body AS reply_body, rr.created_at AS reply_created_at
     FROM reviews r
     JOIN users u ON u.id = r.author_id
     LEFT JOIN review_replies rr ON rr.review_id = r.id
     WHERE r.project_id = ?
     ORDER BY ${orderBy}`,
    [projectId]
  );
}

export async function findReviewById(
  db: D1Database,
  reviewId: string
): Promise<ReviewRecord | null> {
  return queryOne<ReviewRecord>(db, "SELECT * FROM reviews WHERE id = ?", [reviewId]);
}

export async function upsertReviewAndRecomputeProject(
  db: D1Database,
  input: {
    id: string;
    projectId: string;
    authorId: string;
    projectVersionId: string | null;
    ratingUsefulness: number;
    ratingCodeQuality: number;
    ratingDocs: number;
    ratingSupport: number;
    overall: number;
    body: string;
    now: string;
  }
): Promise<void> {
  await runBatch(db, [
    prep(
      db,
      `INSERT INTO reviews (
        id, project_id, author_id, project_version_id,
        rating_usefulness, rating_code_quality, rating_docs, rating_support,
        overall, body, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(project_id, author_id) DO UPDATE SET
        project_version_id = excluded.project_version_id,
        rating_usefulness = excluded.rating_usefulness,
        rating_code_quality = excluded.rating_code_quality,
        rating_docs = excluded.rating_docs,
        rating_support = excluded.rating_support,
        overall = excluded.overall,
        body = excluded.body,
        updated_at = excluded.updated_at`,
      [
        input.id,
        input.projectId,
        input.authorId,
        input.projectVersionId,
        input.ratingUsefulness,
        input.ratingCodeQuality,
        input.ratingDocs,
        input.ratingSupport,
        input.overall,
        input.body,
        input.now,
        input.now
      ]
    ),
    prep(
      db,
      `UPDATE projects SET
        review_count = (SELECT COUNT(*) FROM reviews WHERE project_id = ?),
        avg_overall = COALESCE((SELECT ROUND(AVG(overall), 2) FROM reviews WHERE project_id = ?), 0.0),
        avg_usefulness = COALESCE((SELECT ROUND(AVG(rating_usefulness), 2) FROM reviews WHERE project_id = ?), 0.0),
        avg_code_quality = COALESCE((SELECT ROUND(AVG(rating_code_quality), 2) FROM reviews WHERE project_id = ?), 0.0),
        avg_docs = COALESCE((SELECT ROUND(AVG(rating_docs), 2) FROM reviews WHERE project_id = ?), 0.0),
        avg_support = COALESCE((SELECT ROUND(AVG(rating_support), 2) FROM reviews WHERE project_id = ?), 0.0)
       WHERE id = ?`,
      [
        input.projectId,
        input.projectId,
        input.projectId,
        input.projectId,
        input.projectId,
        input.projectId,
        input.projectId
      ]
    )
  ]);
}

export async function insertReviewReply(
  db: D1Database,
  input: { id: string; reviewId: string; authorId: string; body: string; now: string }
): Promise<void> {
  await executeStmt(
    db,
    `INSERT INTO review_replies (id, review_id, author_id, body, created_at)
     VALUES (?, ?, ?, ?, ?)`,
    [input.id, input.reviewId, input.authorId, input.body, input.now]
  );
}

export async function toggleReviewHelpfulVote(
  db: D1Database,
  input: { voteId: string; reviewId: string; userId: string; now: string }
): Promise<{ helpful: boolean; helpfulCount: number }> {
  const existing = await queryOne<{ id: string }>(
    db,
    "SELECT id FROM review_helpful_votes WHERE review_id = ? AND user_id = ?",
    [input.reviewId, input.userId]
  );

  if (existing) {
    await runBatch(db, [
      prep(db, "DELETE FROM review_helpful_votes WHERE review_id = ? AND user_id = ?", [
        input.reviewId,
        input.userId
      ]),
      prep(
        db,
        "UPDATE reviews SET helpful_count = CASE WHEN helpful_count > 0 THEN helpful_count - 1 ELSE 0 END WHERE id = ?",
        [input.reviewId]
      )
    ]);
  } else {
    await runBatch(db, [
      prep(
        db,
        "INSERT INTO review_helpful_votes (id, review_id, user_id, created_at) VALUES (?, ?, ?, ?)",
        [input.voteId, input.reviewId, input.userId, input.now]
      ),
      prep(db, "UPDATE reviews SET helpful_count = helpful_count + 1 WHERE id = ?", [
        input.reviewId
      ])
    ]);
  }

  const rev = await queryOne<{ helpful_count: number }>(
    db,
    "SELECT helpful_count FROM reviews WHERE id = ?",
    [input.reviewId]
  );
  return {
    helpful: !existing,
    helpfulCount: rev?.helpful_count ?? 0
  };
}
