import { Hono } from "hono";
import type { Env } from "../../../env.d";
import { queryMany } from "../../../db/client";
import type { AuthContext } from "../../../middleware/auth";

interface ReleaseFeedRow {
  release_id: string;
  version: string;
  changelog: string;
  released_at: string;
  project_id: string;
  slug: string;
  title: string;
  tagline: string;
  category: string;
  owner_username: string;
  owner_display_name: string;
}

interface PublishedProjectRow {
  id: string;
  slug: string;
  title: string;
  tagline: string;
  category: string;
  version: string;
  published_at: string | null;
  created_at: string;
  owner_username: string;
  owner_display_name: string;
}

export const feedActivityRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

feedActivityRoutes.get("/activity", async (c) => {
  c.header("Access-Control-Allow-Origin", "*");
  c.header("Cache-Control", "public, max-age=120, stale-while-revalidate=240");

  const limitRaw = Number(c.req.query("limit") ?? "25");
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.trunc(limitRaw), 1), 50) : 25;

  const [releases, launches] = await Promise.all([
    queryMany<ReleaseFeedRow>(
      c.env.DB,
      `SELECT
         pv.id AS release_id,
         pv.version,
         pv.changelog,
         pv.created_at AS released_at,
         p.id AS project_id,
         p.slug,
         p.title,
         p.tagline,
         p.category,
         u.username AS owner_username,
         u.display_name AS owner_display_name
       FROM project_versions pv
       INNER JOIN projects p ON p.id = pv.project_id
       INNER JOIN users u ON u.id = p.owner_user_id
       WHERE p.status = 'published'
         AND p.visibility = 'public'
         AND p.deleted_at IS NULL
         AND u.deleted_at IS NULL
       ORDER BY pv.created_at DESC
       LIMIT ?`,
      [limit]
    ),
    queryMany<PublishedProjectRow>(
      c.env.DB,
      `SELECT
         p.id,
         p.slug,
         p.title,
         p.tagline,
         p.category,
         p.version,
         p.published_at,
         p.created_at,
         u.username AS owner_username,
         u.display_name AS owner_display_name
       FROM projects p
       INNER JOIN users u ON u.id = p.owner_user_id
       WHERE p.status = 'published'
         AND p.visibility = 'public'
         AND p.deleted_at IS NULL
         AND u.deleted_at IS NULL
       ORDER BY COALESCE(p.published_at, p.created_at) DESC
       LIMIT ?`,
      [limit]
    )
  ]);

  const releaseEvents = releases.map((r) => ({
    type: "project.released" as const,
    timestamp: r.released_at,
    id: `rel_${r.release_id}`,
    project: {
      id: r.project_id,
      slug: r.slug,
      title: r.title,
      tagline: r.tagline,
      category: r.category,
      owner: {
        username: r.owner_username,
        display_name: r.owner_display_name
      }
    },
    release: {
      id: r.release_id,
      version: r.version,
      changelog: r.changelog
    }
  }));

  const launchEvents = launches.map((p) => {
    const ts = p.published_at ?? p.created_at;
    return {
      type: "project.published" as const,
      timestamp: ts,
      id: `pub_${p.id}`,
      project: {
        id: p.id,
        slug: p.slug,
        title: p.title,
        tagline: p.tagline,
        category: p.category,
        version: p.version,
        owner: {
          username: p.owner_username,
          display_name: p.owner_display_name
        }
      }
    };
  });

  const events = [...releaseEvents, ...launchEvents]
    .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))
    .slice(0, limit);

  return c.json({
    count: events.length,
    events
  });
});
