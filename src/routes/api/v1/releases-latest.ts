import { Hono } from "hono";
import type { Env } from "../../../env.d";
import { queryOne } from "../../../db/client";
import { findProjectById } from "../../../db/queries/projects";
import { notFound } from "../../../lib/errors";
import type { AuthContext } from "../../../middleware/auth";

interface LatestReleaseRow {
  id: string;
  project_id: string;
  version: string;
  changelog: string;
  created_at: string;
}

export const releasesLatestRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

releasesLatestRoutes.get("/:id/releases/latest", async (c) => {
  c.header("Access-Control-Allow-Origin", "*");
  c.header("Cache-Control", "public, max-age=120, stale-while-revalidate=300");

  const project = await findProjectById(c.env.DB, c.req.param("id"));
  if (!project) throw notFound("Project not found");

  const viewer = c.get("auth")?.user;
  const isOwnerOrAdmin = viewer && (viewer.id === project.owner_user_id || viewer.role === "admin");

  if (project.visibility !== "public" || project.status !== "published") {
    if (!isOwnerOrAdmin) throw notFound("Project not found");
  }

  const latest = await queryOne<LatestReleaseRow>(
    c.env.DB,
    `SELECT id, project_id, version, changelog, created_at
     FROM project_versions
     WHERE project_id = ?
     ORDER BY created_at DESC
     LIMIT 1`,
    [project.id]
  );

  if (!latest) {
    return c.json({
      project_id: project.id,
      slug: project.slug,
      current_version: project.version,
      latest_release: null
    });
  }

  return c.json({
    project_id: project.id,
    slug: project.slug,
    current_version: project.version,
    latest_release: latest
  });
});
