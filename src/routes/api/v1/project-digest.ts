import { Hono } from "hono";
import type { Env } from "../../../env.d";
import { getFeatureFlags } from "../../../config/feature-flags";
import { queryOne } from "../../../db/client";
import { findProjectById } from "../../../db/queries/projects";
import { forbidden, notFound } from "../../../lib/errors";
import { nowIso } from "../../../lib/time";
import { requireAuth, requireScope, type AuthContext } from "../../../middleware/auth";
import { enqueueWebhookEvent } from "../../../services/webhook-delivery";

interface LatestReleaseDigestRow {
  version: string;
  changelog: string;
  created_at: string;
}

export const projectDigestRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

projectDigestRoutes.post("/:id/digest", requireAuth, requireScope("projects:write"), async (c) => {
  const auth = c.get("auth")!;
  const project = await findProjectById(c.env.DB, c.req.param("id"));
  if (!project) throw notFound("Project not found");

  if (project.owner_user_id !== auth.user.id && auth.user.role !== "admin") {
    throw forbidden("Only the project owner can trigger a project digest");
  }

  const latestRelease = await queryOne<LatestReleaseDigestRow>(
    c.env.DB,
    `SELECT version, changelog, created_at
       FROM project_versions
       WHERE project_id = ?
       ORDER BY created_at DESC
       LIMIT 1`,
    [project.id]
  );

  const emittedAt = nowIso();
  const digestPayload = {
    project_id: project.id,
    slug: project.slug,
    title: project.title,
    version: project.version,
    status: project.status,
    visibility: project.visibility,
    metrics: {
      likes: project.like_count,
      comments: project.comment_count,
      reviews: project.review_count,
      avg_overall: project.avg_overall,
      views: project.view_count
    },
    latest_release: latestRelease ?? null,
    emitted_at: emittedAt
  };

  const flags = getFeatureFlags(c.env);
  let queued = false;
  if (flags.webhooks && c.env.WEBHOOK_QUEUE) {
    await enqueueWebhookEvent(c.env.DB, c.env.WEBHOOK_QUEUE, {
      ownerUserId: project.owner_user_id,
      eventType: "project.updated",
      payload: {
        digest: true,
        ...digestPayload
      }
    });
    queued = true;
  }

  return c.json(
    {
      dispatched: true,
      queued,
      digest: digestPayload
    },
    202
  );
});
