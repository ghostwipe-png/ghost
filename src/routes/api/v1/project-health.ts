import { Hono } from "hono";
import type { Env } from "../../../env.d";
import { queryOne } from "../../../db/client";
import { findProjectById } from "../../../db/queries/projects";
import { notFound } from "../../../lib/errors";
import type { AuthContext } from "../../../middleware/auth";

interface LatestReleaseHealthRow {
  version: string;
  created_at: string;
}

interface WebhookDeliveryHealthRow {
  total_deliveries: number;
  successful_deliveries: number;
  dead_lettered_deliveries: number;
}

export const projectHealthRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

projectHealthRoutes.get("/:id/health.json", async (c) => {
  c.header("Access-Control-Allow-Origin", "*");
  c.header("Cache-Control", "public, max-age=120, stale-while-revalidate=300");

  const project = await findProjectById(c.env.DB, c.req.param("id"));
  if (!project) throw notFound("Project not found");

  const viewer = c.get("auth")?.user;
  const isOwnerOrAdmin = viewer && (viewer.id === project.owner_user_id || viewer.role === "admin");

  if (project.visibility !== "public" || project.status !== "published") {
    if (!isOwnerOrAdmin) throw notFound("Project not found");
  }

  const [latestRelease, webhookStats] = await Promise.all([
    queryOne<LatestReleaseHealthRow>(
      c.env.DB,
      `SELECT version, created_at
       FROM project_versions
       WHERE project_id = ?
       ORDER BY created_at DESC
       LIMIT 1`,
      [project.id]
    ),
    queryOne<WebhookDeliveryHealthRow>(
      c.env.DB,
      `SELECT
         COUNT(*) AS total_deliveries,
         SUM(CASE WHEN delivered_at IS NOT NULL THEN 1 ELSE 0 END) AS successful_deliveries,
         SUM(CASE WHEN dead_lettered_at IS NOT NULL THEN 1 ELSE 0 END) AS dead_lettered_deliveries
       FROM webhook_deliveries wd
       INNER JOIN webhooks w ON w.id = wd.webhook_id
       WHERE w.user_id = ?`,
      [project.owner_user_id]
    )
  ]);

  const views = Math.max(project.view_count, 0);
  const engagementRate =
    views > 0
      ? Number(
          (
            ((project.like_count + project.comment_count + project.review_count) / views) *
            100
          ).toFixed(2)
        )
      : 0;

  const totalDeliveries = webhookStats?.total_deliveries ?? 0;
  const successfulDeliveries = webhookStats?.successful_deliveries ?? 0;
  const deliverySuccessRate =
    totalDeliveries > 0 ? Number(((successfulDeliveries / totalDeliveries) * 100).toFixed(2)) : 100;

  return c.json({
    schema: "ghost.project.health/v1",
    checked_at: new Date().toISOString(),
    project_id: project.id,
    slug: project.slug,
    status: project.status,
    visibility: project.visibility,
    version: project.version,
    latest_release: latestRelease ?? null,
    engagement: {
      views: project.view_count,
      likes: project.like_count,
      comments: project.comment_count,
      reviews: project.review_count,
      avg_overall: project.avg_overall,
      engagement_rate_pct: engagementRate
    },
    owner_webhooks: {
      total_deliveries: totalDeliveries,
      successful_deliveries: successfulDeliveries,
      dead_lettered_deliveries: webhookStats?.dead_lettered_deliveries ?? 0,
      success_rate_pct: deliverySuccessRate
    }
  });
});
