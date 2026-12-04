import { Hono } from "hono";
import type { Env } from "../../../env.d";
import { queryMany, queryOne } from "../../../db/client";
import { notFound } from "../../../lib/errors";
import type { AuthContext } from "../../../middleware/auth";

interface UserManifestRow {
  id: string;
  username: string;
  display_name: string;
  bio: string;
  avatar_url: string | null;
  website: string | null;
  location: string | null;
  role: string;
  reputation: number;
  created_at: string;
}

interface UserProjectRow {
  id: string;
  slug: string;
  title: string;
  tagline: string;
  category: string;
  tech_tags_json: string;
  version: string;
  demo_url: string | null;
  repo_url: string | null;
  like_count: number;
  comment_count: number;
  review_count: number;
  avg_overall: number;
  view_count: number;
  published_at: string | null;
  created_at: string;
}

interface UserRecentReleaseRow {
  id: string;
  version: string;
  changelog: string;
  created_at: string;
  project_id: string;
  project_slug: string;
  project_title: string;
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

export const userManifestRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

userManifestRoutes.get("/:username/manifest.json", async (c) => {
  c.header("Access-Control-Allow-Origin", "*");
  c.header("Cache-Control", "public, max-age=180, stale-while-revalidate=360");

  const username = c.req.param("username").trim();
  const user = await queryOne<UserManifestRow>(
    c.env.DB,
    `SELECT id, username, display_name, bio, avatar_url, website, location, role, reputation, created_at
     FROM users
     WHERE LOWER(username) = LOWER(?)
       AND deleted_at IS NULL
       AND banned_at IS NULL
     LIMIT 1`,
    [username]
  );

  if (!user) {
    throw notFound("User not found");
  }

  const rawOrigin =
    c.env.APP_URL && c.env.APP_URL.trim().length > 0
      ? c.env.APP_URL.trim()
      : new URL(c.req.url).origin;
  const origin = rawOrigin.replace(/\/+$/, "");

  const [projects, recentReleases] = await Promise.all([
    queryMany<UserProjectRow>(
      c.env.DB,
      `SELECT
         id, slug, title, tagline, category, tech_tags_json, version,
         demo_url, repo_url, like_count, comment_count, review_count,
         avg_overall, view_count, published_at, created_at
       FROM projects
       WHERE owner_user_id = ?
         AND status = 'published'
         AND visibility = 'public'
         AND deleted_at IS NULL
       ORDER BY COALESCE(published_at, created_at) DESC
       LIMIT 50`,
      [user.id]
    ),
    queryMany<UserRecentReleaseRow>(
      c.env.DB,
      `SELECT
         pv.id,
         pv.version,
         pv.changelog,
         pv.created_at,
         p.id AS project_id,
         p.slug AS project_slug,
         p.title AS project_title
       FROM project_versions pv
       INNER JOIN projects p ON p.id = pv.project_id
       WHERE p.owner_user_id = ?
         AND p.status = 'published'
         AND p.visibility = 'public'
         AND p.deleted_at IS NULL
       ORDER BY pv.created_at DESC
       LIMIT 10`,
      [user.id]
    )
  ]);

  let totalLikes = 0;
  let totalViews = 0;
  let totalReviews = 0;
  let weightedRatingSum = 0;
  const tagCounts = new Map<string, number>();

  const formattedProjects = projects.map((p) => {
    totalLikes += p.like_count;
    totalViews += p.view_count;
    totalReviews += p.review_count;
    weightedRatingSum += p.avg_overall * p.review_count;

    const tags = parseTags(p.tech_tags_json);
    for (const tag of tags) {
      tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
    }

    return {
      id: p.id,
      slug: p.slug,
      title: p.title,
      tagline: p.tagline,
      category: p.category,
      version: p.version,
      tech_tags: tags,
      demo_url: p.demo_url,
      repo_url: p.repo_url,
      url: `${origin}/projects/${encodeURIComponent(p.slug)}`,
      badge_url: `${origin}/badge/${encodeURIComponent(p.slug)}.svg`,
      context_url: `${origin}/api/v1/projects/${encodeURIComponent(p.id)}/context.json`,
      metrics: {
        likes: p.like_count,
        comments: p.comment_count,
        reviews: p.review_count,
        avg_overall: p.avg_overall,
        views: p.view_count
      },
      published_at: p.published_at,
      created_at: p.created_at
    };
  });

  const topSkills = Array.from(tagCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([tag, count]) => ({ tag, project_count: count }));

  const avgRating = totalReviews > 0 ? Number((weightedRatingSum / totalReviews).toFixed(2)) : 0;

  return c.json({
    schema: "ghost.user.manifest/v1",
    generated_at: new Date().toISOString(),
    profile: {
      id: user.id,
      username: user.username,
      display_name: user.display_name,
      bio: user.bio,
      avatar_url: user.avatar_url,
      website: user.website,
      location: user.location,
      role: user.role,
      reputation: user.reputation,
      profile_url: `${origin}/u/${encodeURIComponent(user.username)}`,
      joined_at: user.created_at
    },
    impact: {
      published_projects: formattedProjects.length,
      total_likes: totalLikes,
      total_views: totalViews,
      total_reviews: totalReviews,
      weighted_avg_rating: avgRating
    },
    top_skills: topSkills,
    projects: formattedProjects,
    recent_releases: recentReleases
  });
});
