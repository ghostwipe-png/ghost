import { Hono } from "hono";
import type { Env } from "../../../env.d";
import { queryMany } from "../../../db/client";
import type { AuthContext } from "../../../middleware/auth";

interface TrendingCandidateRow {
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
  updated_at: string;
  owner_username: string;
  owner_display_name: string;
  owner_avatar_url: string | null;
}

function parseTags(json: string): string[] {
  try {
    const parsed = JSON.parse(json) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((t): t is string => typeof t === "string")
      .map((s) => s.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

export const projectsTrendingRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

projectsTrendingRoutes.get("/trending", async (c) => {
  c.header("Access-Control-Allow-Origin", "*");
  c.header("Cache-Control", "public, max-age=120, stale-while-revalidate=240");

  const category = (c.req.query("category") ?? "").trim();
  const limitRaw = Number(c.req.query("limit") ?? "15");
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.trunc(limitRaw), 1), 50) : 15;

  const conditions: string[] = [
    "p.status = 'published'",
    "p.visibility = 'public'",
    "p.deleted_at IS NULL",
    "u.deleted_at IS NULL"
  ];
  const params: string[] = [];

  if (category.length > 0 && category.toLowerCase() !== "all") {
    conditions.push("LOWER(p.category) = LOWER(?)");
    params.push(category);
  }

  const rows = await queryMany<TrendingCandidateRow>(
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
       p.updated_at,
       u.username AS owner_username,
       u.display_name AS owner_display_name,
       u.avatar_url AS owner_avatar_url
     FROM projects p
     INNER JOIN users u ON u.id = p.owner_user_id
     WHERE ${conditions.join(" AND ")}
     ORDER BY COALESCE(p.published_at, p.created_at) DESC
     LIMIT 120`,
    params
  );

  const nowMs = Date.now();
  const ranked = rows
    .map((r) => {
      const anchorIso = r.updated_at || r.published_at || r.created_at;
      const ageHours = Math.max((nowMs - Date.parse(anchorIso)) / (1000 * 3600), 1);
      const engagement =
        r.like_count * 4 +
        r.review_count * 5 +
        r.comment_count * 3 +
        r.avg_overall * 2 +
        Math.log1p(Math.max(r.view_count, 0));

      // Gravity decay over age in hours so fresh + active projects rise naturally
      const momentumScore = engagement / Math.pow(ageHours + 2, 0.85);

      return {
        id: r.id,
        slug: r.slug,
        title: r.title,
        tagline: r.tagline,
        category: r.category,
        tech_tags: parseTags(r.tech_tags_json),
        cover_image_url: r.cover_image_url,
        version: r.version,
        published_at: r.published_at,
        created_at: r.created_at,
        metrics: {
          likes: r.like_count,
          comments: r.comment_count,
          reviews: r.review_count,
          avg_overall: r.avg_overall,
          views: r.view_count
        },
        owner: {
          username: r.owner_username,
          display_name: r.owner_display_name,
          avatar_url: r.owner_avatar_url
        },
        momentum_score: Number(momentumScore.toFixed(4))
      };
    })
    .sort((a, b) => b.momentum_score - a.momentum_score)
    .slice(0, limit);

  return c.json({
    category: category || "all",
    count: ranked.length,
    items: ranked
  });
});
