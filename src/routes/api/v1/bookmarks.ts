import { Hono } from "hono";
import type { Env } from "../../../env.d";
import { findProjectById } from "../../../db/queries/projects";
import { listBookmarkedProjects, toggleBookmark } from "../../../db/queries/bookmarks";
import { randomUuid } from "../../../lib/crypto";
import { notFound } from "../../../lib/errors";
import { nowIso } from "../../../lib/time";
import { requireAuth, type AuthContext } from "../../../middleware/auth";
import { serializeProjectDto } from "./projects";

export const bookmarksRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

bookmarksRoutes.get("/", requireAuth, async (c) => {
  const auth = c.get("auth")!;
  const rows = await listBookmarkedProjects(c.env.DB, auth.user.id);
  return c.json({ items: rows.map(serializeProjectDto) });
});

bookmarksRoutes.post("/:projectId/toggle", requireAuth, async (c) => {
  const auth = c.get("auth")!;
  const project = await findProjectById(c.env.DB, c.req.param("projectId"));
  if (!project) throw notFound("Project not found");

  const res = await toggleBookmark(c.env.DB, {
    id: randomUuid(),
    userId: auth.user.id,
    projectId: project.id,
    now: nowIso()
  });
  return c.json(res);
});
