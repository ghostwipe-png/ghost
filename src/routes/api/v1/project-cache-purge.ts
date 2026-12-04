import { Hono } from "hono";
import type { Env } from "../../../env.d";
import { findProjectById } from "../../../db/queries/projects";
import { forbidden, notFound } from "../../../lib/errors";
import { requireAuth, requireScope, type AuthContext } from "../../../middleware/auth";
import { buildAndCacheSitemap } from "../../../services/sitemap";

export const projectCachePurgeRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

projectCachePurgeRoutes.post(
  "/:id/cache/purge",
  requireAuth,
  requireScope("projects:write"),
  async (c) => {
    const auth = c.get("auth")!;
    const project = await findProjectById(c.env.DB, c.req.param("id"));
    if (!project) throw notFound("Project not found");

    if (project.owner_user_id !== auth.user.id && auth.user.role !== "admin") {
      throw forbidden("Only the project owner can purge project caches");
    }

    const purgedKeys: string[] = [];

    if (c.env.KV) {
      const candidateKeys = [
        "seo:sitemap_xml",
        `project:context:${project.id}`,
        `project:card:${project.id}`,
        `project:stack:${project.id}`,
        `project:health:${project.id}`
      ];

      await Promise.all(
        candidateKeys.map(async (key) => {
          await c.env.KV.delete(key);
          purgedKeys.push(key);
        })
      );

      await buildAndCacheSitemap(c.env.DB, c.env.KV, c.env.APP_URL);
    }

    return c.json({
      purged: true,
      project_id: project.id,
      slug: project.slug,
      purged_keys: purgedKeys,
      sitemap_rebuilt: Boolean(c.env.KV),
      purged_at: new Date().toISOString()
    });
  }
);
