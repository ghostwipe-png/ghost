import { Hono } from "hono";
import type { Env } from "../../../env.d";
import { findProjectById } from "../../../db/queries/projects";
import { notFound } from "../../../lib/errors";
import type { AuthContext } from "../../../middleware/auth";

export const projectCardRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

projectCardRoutes.get("/:id/card.json", async (c) => {
  c.header("Access-Control-Allow-Origin", "*");
  c.header("Cache-Control", "public, max-age=180, stale-while-revalidate=360");

  const project = await findProjectById(c.env.DB, c.req.param("id"));
  if (!project) throw notFound("Project not found");

  const viewer = c.get("auth")?.user;
  const isOwnerOrAdmin = viewer && (viewer.id === project.owner_user_id || viewer.role === "admin");

  if (project.visibility !== "public" || project.status !== "published") {
    if (!isOwnerOrAdmin) throw notFound("Project not found");
  }

  const rawOrigin =
    c.env.APP_URL && c.env.APP_URL.trim().length > 0
      ? c.env.APP_URL.trim()
      : new URL(c.req.url).origin;
  const origin = rawOrigin.replace(/\/+$/, "");

  const projectPath = `/projects/${encodeURIComponent(project.slug)}`;
  const embedPath = `/embed/projects/${encodeURIComponent(project.slug)}`;
  const badgePath = `/badge/${encodeURIComponent(project.slug)}.svg`;

  let tags: string[] = [];
  try {
    const parsed = JSON.parse(project.tech_tags_json) as unknown;
    if (Array.isArray(parsed)) {
      tags = parsed.filter((t): t is string => typeof t === "string");
    }
  } catch {
    tags = [];
  }

  return c.json({
    schema: "ghost.project.card/v1",
    project_id: project.id,
    slug: project.slug,
    title: project.title,
    tagline: project.tagline,
    category: project.category,
    version: project.version,
    tech_tags: tags,
    cover_image_url: project.cover_image_url,
    demo_url: project.demo_url,
    repo_url: project.repo_url,
    urls: {
      page: `${origin}${projectPath}`,
      embed: `${origin}${embedPath}`,
      badge_svg: `${origin}${badgePath}`,
      context_json: `${origin}/api/v1/projects/${encodeURIComponent(project.id)}/context.json`,
      attestation_json: `${origin}/api/v1/projects/${encodeURIComponent(project.id)}/attestation.json`,
      stack_json: `${origin}/api/v1/projects/${encodeURIComponent(project.id)}/stack.json`,
      latest_release_json: `${origin}/api/v1/projects/${encodeURIComponent(project.id)}/releases/latest`
    },
    metrics: {
      likes: project.like_count,
      comments: project.comment_count,
      reviews: project.review_count,
      avg_overall: project.avg_overall,
      views: project.view_count
    },
    embed_html: `<iframe src="${origin}${embedPath}" width="100%" height="240" loading="lazy" style="border:0;border-radius:12px;"></iframe>`
  });
});
