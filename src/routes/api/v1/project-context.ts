import { Hono } from "hono";
import type { Env } from "../../../env.d";
import { queryMany, queryOne } from "../../../db/client";
import { findProjectById } from "../../../db/queries/projects";
import { notFound } from "../../../lib/errors";
import type { AuthContext } from "../../../middleware/auth";

interface ReleaseSummaryRow {
  version: string;
  changelog: string;
  created_at: string;
}

interface ReviewSummaryRow {
  overall: number;
  body: string;
  created_at: string;
  author_username: string;
}

interface OwnerSummaryRow {
  username: string;
  display_name: string;
  reputation: number;
}

export const projectContextRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

projectContextRoutes.get("/:id/context.json", async (c) => {
  c.header("Access-Control-Allow-Origin", "*");
  c.header("Cache-Control", "public, max-age=300, stale-while-revalidate=600");

  const project = await findProjectById(c.env.DB, c.req.param("id"));
  if (!project) throw notFound("Project not found");

  const viewer = c.get("auth")?.user;
  const isOwnerOrAdmin = viewer && (viewer.id === project.owner_user_id || viewer.role === "admin");

  if (project.visibility !== "public" || project.status !== "published") {
    if (!isOwnerOrAdmin) throw notFound("Project not found");
  }

  const maxCharsRaw = Number(c.req.query("max_chars") ?? "4000");
  const maxChars = Number.isFinite(maxCharsRaw)
    ? Math.min(Math.max(Math.trunc(maxCharsRaw), 500), 16000)
    : 4000;

  const [owner, releases, reviews] = await Promise.all([
    queryOne<OwnerSummaryRow>(
      c.env.DB,
      `SELECT username, display_name, reputation
       FROM users
       WHERE id = ? AND deleted_at IS NULL
       LIMIT 1`,
      [project.owner_user_id]
    ),
    queryMany<ReleaseSummaryRow>(
      c.env.DB,
      `SELECT version, changelog, created_at
       FROM project_versions
       WHERE project_id = ?
       ORDER BY created_at DESC
       LIMIT 5`,
      [project.id]
    ),
    queryMany<ReviewSummaryRow>(
      c.env.DB,
      `SELECT r.overall, r.body, r.created_at, u.username AS author_username
       FROM reviews r
       INNER JOIN users u ON u.id = r.author_id
       WHERE r.project_id = ? AND u.deleted_at IS NULL
       ORDER BY r.overall DESC, r.created_at DESC
       LIMIT 5`,
      [project.id]
    )
  ]);

  let tags: string[] = [];
  try {
    const parsed = JSON.parse(project.tech_tags_json) as unknown;
    if (Array.isArray(parsed)) {
      tags = parsed.filter((t): t is string => typeof t === "string");
    }
  } catch {
    tags = [];
  }

  const description =
    project.description.length > maxChars
      ? `${project.description.slice(0, maxChars)}…`
      : project.description;

  return c.json({
    schema: "ghost.project.context/v1",
    generated_at: new Date().toISOString(),
    project: {
      id: project.id,
      slug: project.slug,
      title: project.title,
      tagline: project.tagline,
      category: project.category,
      version: project.version,
      tech_tags: tags,
      demo_url: project.demo_url,
      repo_url: project.repo_url,
      description,
      stats: {
        likes: project.like_count,
        comments: project.comment_count,
        reviews: project.review_count,
        avg_overall: project.avg_overall,
        views: project.view_count
      }
    },
    maintainer: owner
      ? {
          username: owner.username,
          display_name: owner.display_name,
          reputation: owner.reputation
        }
      : null,
    recent_releases: releases,
    top_reviews: reviews.map((rev) => ({
      author: rev.author_username,
      overall: rev.overall,
      body: rev.body.slice(0, 400),
      created_at: rev.created_at
    }))
  });
});
