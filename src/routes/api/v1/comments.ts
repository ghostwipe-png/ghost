import { Hono } from "hono";
import type { Env } from "../../../env.d";
import { COMMENT_EDIT_WINDOW_MS, MAX_COMMENT_DEPTH } from "../../../config/constants";
import { findProjectById } from "../../../db/queries/projects";
import {
  createCommentWithCount,
  findCommentById,
  listCommentsByProject,
  softDeleteCommentWithCount,
  updateCommentBody
} from "../../../db/queries/comments";
import { randomUuid } from "../../../lib/crypto";
import { badRequest, forbidden, notFound } from "../../../lib/errors";
import { nowIso } from "../../../lib/time";
import { createCommentSchema, updateCommentSchema } from "../../../lib/validators";
import { requireAuth, type AuthContext } from "../../../middleware/auth";
import { rateLimit } from "../../../middleware/rate-limit";
import { renderMarkdownLite } from "../../../services/markdown";
import { notifyUser } from "../../../services/notifications";

export const commentsRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

commentsRoutes.get("/:projectId/comments", async (c) => {
  const comments = await listCommentsByProject(c.env.DB, c.req.param("projectId"));
  return c.json({
    items: comments.map((cm) => ({
      ...cm,
      body_html: cm.deleted_at ? "<p><em>Comment removed</em></p>" : renderMarkdownLite(cm.body)
    }))
  });
});

commentsRoutes.post(
  "/:projectId/comments",
  requireAuth,
  rateLimit({ bucket: "comments-create", limit: 10, windowSeconds: 3600 }),
  async (c) => {
    const auth = c.get("auth")!;
    const project = await findProjectById(c.env.DB, c.req.param("projectId"));
    if (!project) throw notFound("Project not found");

    const raw = await c.req.json().catch(() => null);
    const parsed = createCommentSchema.safeParse(raw);
    if (!parsed.success) {
      throw badRequest("Invalid comment", parsed.error.flatten());
    }

    let parentComment = null;
    if (parsed.data.parent_id) {
      parentComment = await findCommentById(c.env.DB, parsed.data.parent_id);
      if (!parentComment || parentComment.project_id !== project.id) {
        throw badRequest("Invalid parent comment");
      }
      if (parentComment.parent_id) {
        // Parent already has a parent -> depth would exceed 2
        throw badRequest(`Maximum comment nesting depth (${MAX_COMMENT_DEPTH}) exceeded`);
      }
    }

    const commentId = randomUuid();
    const now = nowIso();
    await createCommentWithCount(c.env.DB, {
      id: commentId,
      projectId: project.id,
      authorId: auth.user.id,
      parentId: parsed.data.parent_id ?? null,
      body: parsed.data.body,
      now
    });

    if (parentComment) {
      await notifyUser(c.env.DB, {
        recipientUserId: parentComment.author_id,
        actorUserId: auth.user.id,
        type: "reply",
        targetType: "comment",
        targetId: commentId,
        payload: { project_slug: project.slug }
      });
    } else {
      await notifyUser(c.env.DB, {
        recipientUserId: project.owner_user_id,
        actorUserId: auth.user.id,
        type: "comment",
        targetType: "project",
        targetId: project.id,
        payload: { project_slug: project.slug }
      });
    }

    return c.json({ id: commentId, created_at: now }, 201);
  }
);

commentsRoutes.patch("/comments/:commentId", requireAuth, async (c) => {
  const auth = c.get("auth")!;
  const comment = await findCommentById(c.env.DB, c.req.param("commentId"));
  if (!comment || comment.deleted_at) throw notFound("Comment not found");
  if (comment.author_id !== auth.user.id) throw forbidden("Not your comment");

  const elapsed = Date.now() - Date.parse(comment.created_at);
  if (elapsed > COMMENT_EDIT_WINDOW_MS) {
    throw badRequest("Comments can only be edited within 15 minutes of posting");
  }

  const raw = await c.req.json().catch(() => null);
  const parsed = updateCommentSchema.safeParse(raw);
  if (!parsed.success) throw badRequest("Invalid comment update", parsed.error.flatten());

  const now = nowIso();
  await updateCommentBody(c.env.DB, comment.id, parsed.data.body, now);
  return c.json({ id: comment.id, edited_at: now });
});

commentsRoutes.delete("/comments/:commentId", requireAuth, async (c) => {
  const auth = c.get("auth")!;
  const comment = await findCommentById(c.env.DB, c.req.param("commentId"));
  if (!comment || comment.deleted_at) throw notFound("Comment not found");
  if (comment.author_id !== auth.user.id && auth.user.role !== "admin") {
    throw forbidden("Not authorized to delete comment");
  }

  await softDeleteCommentWithCount(c.env.DB, comment.id, comment.project_id, nowIso());
  return c.json({ deleted: true });
});
