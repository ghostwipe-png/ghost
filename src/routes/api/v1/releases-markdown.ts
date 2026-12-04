import { Hono } from "hono";
import type { Env } from "../../../env.d";
import { queryMany } from "../../../db/client";
import { findProjectById } from "../../../db/queries/projects";
import { notFound } from "../../../lib/errors";
import type { AuthContext } from "../../../middleware/auth";

interface MarkdownReleaseRow {
  id: string;
  version: string;
  changelog: string;
  created_at: string;
}

export const releasesMarkdownRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

releasesMarkdownRoutes.get("/:id/releases.md", async (c) => {
  c.header("Access-Control-Allow-Origin", "*");
  c.header("Cache-Control", "public, max-age=180, stale-while-revalidate=360");
  c.header("X-Content-Type-Options", "nosniff");

  const project = await findProjectById(c.env.DB, c.req.param("id"));
  if (!project) throw notFound("Project not found");

  const viewer = c.get("auth")?.user;
  const isOwnerOrAdmin = viewer && (viewer.id === project.owner_user_id || viewer.role === "admin");

  if (project.visibility !== "public" || project.status !== "published") {
    if (!isOwnerOrAdmin) throw notFound("Project not found");
  }

  const releases = await queryMany<MarkdownReleaseRow>(
    c.env.DB,
    `SELECT id, version, changelog, created_at
     FROM project_versions
     WHERE project_id = ?
     ORDER BY created_at DESC
     LIMIT 50`,
    [project.id]
  );

  const lines: string[] = [
    `# ${project.title} — Changelog`,
    "",
    `${project.tagline}`,
    "",
    `- **Current Version:** \`v${project.version}\``,
    `- **Category:** ${project.category}`,
    ...(project.repo_url ? [`- **Repository:** ${project.repo_url}`] : []),
    ...(project.demo_url ? [`- **Live Demo:** ${project.demo_url}`] : []),
    ""
  ];

  if (releases.length === 0) {
    lines.push("_No releases recorded yet._");
  } else {
    for (const rel of releases) {
      const dateLabel = rel.created_at.slice(0, 10);
      lines.push(`## v${rel.version} (${dateLabel})`, "", rel.changelog.trim(), "");
    }
  }

  return c.text(`${lines.join("\n").trim()}\n`, 200, {
    "Content-Type": "text/markdown; charset=utf-8"
  });
});
