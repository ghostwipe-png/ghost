import { Hono } from "hono";
import type { Env } from "../../../env.d";
import { queryMany } from "../../../db/client";
import { findProjectById } from "../../../db/queries/projects";
import { badRequest, notFound } from "../../../lib/errors";
import type { AuthContext } from "../../../middleware/auth";

interface ReleaseCompareRow {
  id: string;
  project_id: string;
  version: string;
  changelog: string;
  created_at: string;
}

export const releasesCompareRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

releasesCompareRoutes.get("/:id/releases/compare", async (c) => {
  c.header("Access-Control-Allow-Origin", "*");
  c.header("Cache-Control", "public, max-age=120, stale-while-revalidate=300");

  const project = await findProjectById(c.env.DB, c.req.param("id"));
  if (!project) throw notFound("Project not found");

  const viewer = c.get("auth")?.user;
  const isOwnerOrAdmin = viewer && (viewer.id === project.owner_user_id || viewer.role === "admin");

  if (project.visibility !== "public" || project.status !== "published") {
    if (!isOwnerOrAdmin) throw notFound("Project not found");
  }

  const allReleases = await queryMany<ReleaseCompareRow>(
    c.env.DB,
    `SELECT id, project_id, version, changelog, created_at
     FROM project_versions
     WHERE project_id = ?
     ORDER BY created_at ASC`,
    [project.id]
  );

  if (allReleases.length === 0) {
    throw notFound("No recorded releases found for this project");
  }

  const fromParam = (c.req.query("from") ?? "").trim().replace(/^v/i, "");
  const toParam = (c.req.query("to") ?? "").trim().replace(/^v/i, "");

  const toIdx =
    toParam.length > 0
      ? allReleases.findIndex((r) => r.version.toLowerCase() === toParam.toLowerCase())
      : allReleases.length - 1;

  if (toIdx === -1) {
    throw badRequest(`Target release version "${toParam}" not found`);
  }

  const fromIdx =
    fromParam.length > 0
      ? allReleases.findIndex((r) => r.version.toLowerCase() === fromParam.toLowerCase())
      : Math.max(0, toIdx - 1);

  if (fromIdx === -1) {
    throw badRequest(`Baseline release version "${fromParam}" not found`);
  }

  const startIdx = Math.min(fromIdx, toIdx);
  const endIdx = Math.max(fromIdx, toIdx);
  const releasesInRange = allReleases.slice(startIdx, endIdx + 1);

  const combinedChangelog = releasesInRange
    .map((r) => `## v${r.version} (${r.created_at})\n${r.changelog}`)
    .join("\n\n");

  return c.json({
    project_id: project.id,
    slug: project.slug,
    current_version: project.version,
    from: allReleases[startIdx],
    to: allReleases[endIdx],
    releases_count: releasesInRange.length,
    releases: releasesInRange,
    combined_changelog: combinedChangelog
  });
});
