import { Hono } from "hono";
import type { Env } from "../../../env.d";
import { findProjectById, findProjectBySlug } from "../../../db/queries/projects";
import {
  findReviewById,
  insertReviewReply,
  listReviewsByProject,
  toggleReviewHelpfulVote,
  upsertReviewAndRecomputeProject
} from "../../../db/queries/reviews";
import { queryOne } from "../../../db/client";
import { randomUuid } from "../../../lib/crypto";
import { badRequest, forbidden, notFound } from "../../../lib/errors";
import { nowIso } from "../../../lib/time";
import { createReplySchema, upsertReviewSchema } from "../../../lib/validators";
import { requireAuth, type AuthContext } from "../../../middleware/auth";
import { renderMarkdownLite } from "../../../services/markdown";
import { notifyUser } from "../../../services/notifications";

export const reviewsRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

reviewsRoutes.get("/by-slug/:slug/reviews", async (c) => {
  c.header("Access-Control-Allow-Origin", "*");
  const project = await findProjectBySlug(c.env.DB, c.req.param("slug"));
  if (!project) throw notFound("Project not found");

  const sortParam = c.req.query("sort") ?? "newest";
  const sort =
    sortParam === "highest" || sortParam === "lowest" || sortParam === "helpful"
      ? sortParam
      : "newest";

  const items = await listReviewsByProject(c.env.DB, project.id, sort);
  return c.json({
    items: items.map((r) => ({
      ...r,
      body_html: renderMarkdownLite(r.body)
    }))
  });
});

reviewsRoutes.post("/:projectId/reviews", requireAuth, async (c) => {
  const auth = c.get("auth")!;
  const project = await findProjectById(c.env.DB, c.req.param("projectId"));
  if (!project) throw notFound("Project not found");

  const raw = await c.req.json().catch(() => null);
  const parsed = upsertReviewSchema.safeParse(raw);
  if (!parsed.success) {
    throw badRequest("Invalid review payload", parsed.error.flatten());
  }

  const latestVersion = await queryOne<{ id: string }>(
    c.env.DB,
    "SELECT id FROM project_versions WHERE project_id = ? ORDER BY created_at DESC LIMIT 1",
    [project.id]
  );

  const avg =
    (parsed.data.rating_usefulness +
      parsed.data.rating_code_quality +
      parsed.data.rating_docs +
      parsed.data.rating_support) /
    4;
  const overall = Number(avg.toFixed(1));
  const reviewId = randomUuid();
  const now = nowIso();

  await upsertReviewAndRecomputeProject(c.env.DB, {
    id: reviewId,
    projectId: project.id,
    authorId: auth.user.id,
    projectVersionId: latestVersion?.id ?? null,
    ratingUsefulness: parsed.data.rating_usefulness,
    ratingCodeQuality: parsed.data.rating_code_quality,
    ratingDocs: parsed.data.rating_docs,
    ratingSupport: parsed.data.rating_support,
    overall,
    body: parsed.data.body,
    now
  });

  await notifyUser(c.env.DB, {
    recipientUserId: project.owner_user_id,
    actorUserId: auth.user.id,
    type: "review",
    targetType: "project",
    targetId: project.id,
    payload: { overall, slug: project.slug }
  });

  return c.json({ id: reviewId, overall }, 201);
});

reviewsRoutes.post("/reviews/:reviewId/reply", requireAuth, async (c) => {
  const auth = c.get("auth")!;
  const review = await findReviewById(c.env.DB, c.req.param("reviewId"));
  if (!review) throw notFound("Review not found");

  const project = await findProjectById(c.env.DB, review.project_id);
  if (!project) throw notFound("Project not found");
  if (project.owner_user_id !== auth.user.id && auth.user.role !== "admin") {
    throw forbidden("Only project owner can reply to reviews");
  }

  const raw = await c.req.json().catch(() => null);
  const parsed = createReplySchema.safeParse(raw);
  if (!parsed.success) throw badRequest("Invalid reply payload", parsed.error.flatten());

  const replyId = randomUuid();
  const now = nowIso();
  await insertReviewReply(c.env.DB, {
    id: replyId,
    reviewId: review.id,
    authorId: auth.user.id,
    body: parsed.data.body,
    now
  });

  await notifyUser(c.env.DB, {
    recipientUserId: review.author_id,
    actorUserId: auth.user.id,
    type: "review_reply",
    targetType: "review",
    targetId: review.id,
    payload: { project_slug: project.slug }
  });

  return c.json({ id: replyId, created_at: now }, 201);
});

reviewsRoutes.post("/reviews/:reviewId/helpful", requireAuth, async (c) => {
  const auth = c.get("auth")!;
  const review = await findReviewById(c.env.DB, c.req.param("reviewId"));
  if (!review) throw notFound("Review not found");

  const res = await toggleReviewHelpfulVote(c.env.DB, {
    voteId: randomUuid(),
    reviewId: review.id,
    userId: auth.user.id,
    now: nowIso()
  });

  return c.json({ helpful: res.helpful, helpful_count: res.helpfulCount });
});
