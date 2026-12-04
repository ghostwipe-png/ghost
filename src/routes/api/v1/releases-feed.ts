import { Hono } from "hono";
import type { Env } from "../../../env.d";
import { queryMany } from "../../../db/client";
import { findProjectById } from "../../../db/queries/projects";
import { notFound } from "../../../lib/errors";
import type { AuthContext } from "../../../middleware/auth";

interface ReleaseFeedItemRow {
  id: string;
  project_id: string;
  version: string;
  changelog: string;
  created_at: string;
}

export const releasesFeedRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

releasesFeedRoutes.get("/:id/releases.json", async (c) => {
  c.header("Access-Control-Allow-Origin", "*");
  c.header("Cache-Control", "public, max-age=120, stale-while-revalidate=300");

  const project = await findProjectById(c.env.DB, c.req.param("id"));
  if (!project) throw notFound("Project not found");

  const viewer = c.get("auth")?.user;
  const isOwnerOrAdmin = viewer && (viewer.id === project.owner_user_id || viewer.role === "admin");

  if (project.visibility !== "public" || project.status !== "published") {
    if (!isOwnerOrAdmin) throw notFound("Project not found");
  }

  const limitRaw = Number(c.req.query("limit") ?? "30");
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.trunc(limitRaw), 1), 100) : 30;

  const releases = await queryMany<ReleaseFeedItemRow>(
    c.env.DB,
    `SELECT id, project_id, version, changelog, created_at
     FROM project_versions
     WHERE project_id = ?
     ORDER BY created_at DESC
     LIMIT ?`,
    [project.id, limit]
  );

  return c.json({
    schema: "ghost.project.releases/v1",
    project_id: project.id,
    slug: project.slug,
    title: project.title,
    current_version: project.version,
    count: releases.length,
    releases
  });
});
