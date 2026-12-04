import { Hono } from "hono";
import type { Env } from "../../../env.d";
import { queryMany } from "../../../db/client";
import { findProjectById } from "../../../db/queries/projects";
import { notFound } from "../../../lib/errors";
import type { AuthContext } from "../../../middleware/auth";

interface RelatedProjectRow {
  id: string;
  slug: string;
  title: string;
  tagline: string;
  category: string;
  tech_tags_json: string;
  version: string;
  like_count: number;
  avg_overall: number;
  owner_username: string;
}

function parseTags(json: string): string[] {
  try {
    const parsed = JSON.parse(json) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === "string")
      .map((t) => t.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

export const projectStackRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

projectStackRoutes.get("/:id/stack.json", async (c) => {
  c.header("Access-Control-Allow-Origin", "*");
  c.header("Cache-Control", "public, max-age=180, stale-while-revalidate=360");

  const project = await findProjectById(c.env.DB, c.req.param("id"));
  if (!project) throw notFound("Project not found");

  const viewer = c.get("auth")?.user;
  const isOwnerOrAdmin = viewer && (viewer.id === project.owner_user_id || viewer.role === "admin");

  if (project.visibility !== "public" || project.status !== "published") {
    if (!isOwnerOrAdmin) throw notFound("Project not found");
  }

  const sourceTags = parseTags(project.tech_tags_json);
  const sourceTagSet = new Set(sourceTags.map((t) => t.toLowerCase()));

  const candidates = await queryMany<RelatedProjectRow>(
    c.env.DB,
    `SELECT
       p.id,
       p.slug,
       p.title,
       p.tagline,
       p.category,
       p.tech_tags_json,
       p.version,
       p.like_count,
       p.avg_overall,
       u.username AS owner_username
     FROM projects p
     INNER JOIN users u ON u.id = p.owner_user_id
     WHERE p.id != ?
       AND p.status = 'published'
       AND p.visibility = 'public'
       AND p.deleted_at IS NULL
       AND u.deleted_at IS NULL
     ORDER BY p.like_count DESC, p.updated_at DESC
     LIMIT 80`,
    [project.id]
  );

  const related = candidates
    .map((row) => {
      const rowTags = parseTags(row.tech_tags_json);
      const sharedTags = rowTags.filter((tag) => sourceTagSet.has(tag.toLowerCase()));
      const sameCategory = row.category.toLowerCase() === project.category.toLowerCase();
      const score =
        sharedTags.length * 3 + (sameCategory ? 2 : 0) + Math.min(row.like_count, 10) * 0.1;

      return {
        id: row.id,
        slug: row.slug,
        title: row.title,
        tagline: row.tagline,
        category: row.category,
        version: row.version,
        owner_username: row.owner_username,
        like_count: row.like_count,
        avg_overall: row.avg_overall,
        same_category: sameCategory,
        shared_tags: sharedTags,
        similarity_score: Number(score.toFixed(2))
      };
    })
    .filter((item) => item.similarity_score > 0)
    .sort((a, b) => b.similarity_score - a.similarity_score)
    .slice(0, 10);

  return c.json({
    schema: "ghost.project.stack/v1",
    project_id: project.id,
    slug: project.slug,
    category: project.category,
    tech_stack: sourceTags,
    related_count: related.length,
    related_projects: related
  });
});
