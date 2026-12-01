import { Hono } from "hono";
import type { Env } from "../../../env.d";
import { findProjectById } from "../../../db/queries/projects";
import { toggleProjectLike } from "../../../db/queries/likes";
import { randomUuid } from "../../../lib/crypto";
import { notFound } from "../../../lib/errors";
import { nowIso } from "../../../lib/time";
import { requireAuth, type AuthContext } from "../../../middleware/auth";
import { notifyUser } from "../../../services/notifications";

export const likesRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

likesRoutes.post("/:id/like", requireAuth, async (c) => {
  const auth = c.get("auth")!;
  const project = await findProjectById(c.env.DB, c.req.param("id"));
  if (!project) throw notFound("Project not found");

  const res = await toggleProjectLike(c.env.DB, {
    likeId: randomUuid(),
    projectId: project.id,
    userId: auth.user.id,
    now: nowIso()
  });

  if (res.liked) {
    await notifyUser(c.env.DB, {
      recipientUserId: project.owner_user_id,
      actorUserId: auth.user.id,
      type: "like",
      targetType: "project",
      targetId: project.id,
      payload: { slug: project.slug, title: project.title }
    });
  }

  return c.json({ liked: res.liked, like_count: res.likeCount });
});
