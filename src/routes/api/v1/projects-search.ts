import { Hono } from "hono";
import type { Env } from "../../../env.d";
import { queryMany } from "../../../db/client";
import type { AuthContext } from "../../../middleware/auth";

interface ProjectSearchRow {
  id: string;
  slug: string;
  title: string;
  tagline: string;
  category: string;
  tech_tags_json: string;
  cover_image_url: string | null;
  version: string;
  like_count: number;
  comment_count: number;
  review_count: number;
  avg_overall: number;
  view_count: number;
  published_at: string | null;
  created_at: string;
  owner_username: string;
  owner_display_name: string;
  owner_avatar_url: string | null;
}

const SORT_SQL: Record<string, string> = {
  newest: "COALESCE(p.published_at, p.created_at) DESC",
  popular: "(p.like_count * 3 + p.view_count + p.comment_count * 2) DESC",
  top_rated:
    "(p.avg_overall * 10 + p.review_count) DESC, COALESCE(p.published_at, p.created_at) DESC"
};

export const projectsSearchRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

projectsSearchRoutes.get("/search", async (c) => {
  c.header("Access-Control-Allow-Origin", "*");
  c.header("Cache-Control", "public, max-age=60, stale-while-revalidate=120");

  const qRaw = (c.req.query("q") ?? "").trim().toLowerCase();
  const categoryRaw = (c.req.query("category") ?? "").trim();
  const tagRaw = (c.req.query("tag") ?? "").trim().toLowerCase();
  const sortKey = (c.req.query("sort") ?? "newest").trim();

  const limitRaw = Number(c.req.query("limit") ?? "20");
  const offsetRaw = Number(c.req.query("offset") ?? "0");
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.trunc(limitRaw), 1), 50) : 20;
  const offset = Number.isFinite(offsetRaw) ? Math.max(Math.trunc(offsetRaw), 0) : 0;

  const conditions: string[] = [
    "p.status = 'published'",
    "p.visibility = 'public'",
    "p.deleted_at IS NULL",
    "u.deleted_at IS NULL"
  ];
  const params: string[] = [];

  if (qRaw.length > 0) {
    const pattern = `%${qRaw}%`;
    conditions.push(
      "(LOWER(p.title) LIKE ? OR LOWER(p.tagline) LIKE ? OR LOWER(p.description) LIKE ? OR LOWER(p.tech_tags_json) LIKE ? OR LOWER(u.username) LIKE ?)"
    );
    params.push(pattern, pattern, pattern, pattern, pattern);
  }

  if (categoryRaw.length > 0 && categoryRaw.toLowerCase() !== "all") {
    conditions.push("LOWER(p.category) = LOWER(?)");
    params.push(categoryRaw);
  }

  if (tagRaw.length > 0) {
    conditions.push("LOWER(p.tech_tags_json) LIKE ?");
    params.push(`%${tagRaw}%`);
  }

  const orderBy = SORT_SQL[sortKey] ?? SORT_SQL.newest;

  const rows = await queryMany<ProjectSearchRow>(
    c.env.DB,
    `SELECT
       p.id,
       p.slug,
       p.title,
       p.tagline,
       p.category,
       p.tech_tags_json,
       p.cover_image_url,
       p.version,
       p.like_count,
       p.comment_count,
       p.review_count,
       p.avg_overall,
       p.view_count,
       p.published_at,
       p.created_at,
       u.username AS owner_username,
       u.display_name AS owner_display_name,
       u.avatar_url AS owner_avatar_url
     FROM projects p
     INNER JOIN users u ON u.id = p.owner_user_id
     WHERE ${conditions.join(" AND ")}
     ORDER BY ${orderBy}
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  const items = rows.map((r) => {
    let tags: string[] = [];
    try {
      const parsed = JSON.parse(r.tech_tags_json) as unknown;
      if (Array.isArray(parsed)) {
        tags = parsed.filter((t): t is string => typeof t === "string");
      }
    } catch {
      tags = [];
    }

    return {
      id: r.id,
      slug: r.slug,
      title: r.title,
      tagline: r.tagline,
      category: r.category,
      tech_tags: tags,
      cover_image_url: r.cover_image_url,
      version: r.version,
      like_count: r.like_count,
      comment_count: r.comment_count,
      review_count: r.review_count,
      avg_overall: r.avg_overall,
      view_count: r.view_count,
      published_at: r.published_at,
      created_at: r.created_at,
      owner: {
        username: r.owner_username,
        display_name: r.owner_display_name,
        avatar_url: r.owner_avatar_url
      }
    };
  });

  return c.json({
    query: {
      q: qRaw || null,
      category: categoryRaw || null,
      tag: tagRaw || null,
      sort: sortKey in SORT_SQL ? sortKey : "newest",
      limit,
      offset
    },
    count: items.length,
    items
  });
});
