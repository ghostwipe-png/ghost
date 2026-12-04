import { Hono } from "hono";
import type { Env } from "../../../env.d";
import { getFeatureFlags } from "../../../config/feature-flags";
import { prep, queryOne } from "../../../db/client";
import { findProjectById } from "../../../db/queries/projects";
import { runBatch } from "../../../db/transactions";
import { randomUuid } from "../../../lib/crypto";
import { badRequest, conflict, forbidden, notFound } from "../../../lib/errors";
import { nowIso } from "../../../lib/time";
import { requireAuth, requireScope, type AuthContext } from "../../../middleware/auth";
import { enqueueWebhookEvent } from "../../../services/webhook-delivery";

interface TargetVersionRow {
  id: string;
  project_id: string;
  version: string;
  changelog: string;
  created_at: string;
}

export const releasesRollbackRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

releasesRollbackRoutes.post(
  "/:id/releases/rollback",
  requireAuth,
  requireScope("projects:write"),
  async (c) => {
    const auth = c.get("auth")!;
    const project = await findProjectById(c.env.DB, c.req.param("id"));
    if (!project) throw notFound("Project not found");

    if (project.owner_user_id !== auth.user.id && auth.user.role !== "admin") {
      throw forbidden("Only the project owner can roll back a release");
    }

    const body = (await c.req.json().catch(() => null)) as {
      version?: string;
      reason?: string;
    } | null;

    const targetVersion =
      typeof body?.version === "string" ? body.version.trim().replace(/^v/i, "") : "";
    if (!targetVersion) {
      throw badRequest("Target version is required");
    }

    if (targetVersion === project.version) {
      throw conflict(`Project is already running version ${targetVersion}`);
    }

    const historical = await queryOne<TargetVersionRow>(
      c.env.DB,
      `SELECT id, project_id, version, changelog, created_at
       FROM project_versions
       WHERE project_id = ? AND LOWER(version) = LOWER(?)
       ORDER BY created_at DESC
       LIMIT 1`,
      [project.id, targetVersion]
    );

    if (!historical) {
      throw notFound(`Version ${targetVersion} was not found in release history`);
    }

    const now = nowIso();
    const rollbackEntryId = randomUuid();
    const reasonText =
      typeof body?.reason === "string" && body.reason.trim().length > 0
        ? body.reason.trim().slice(0, 2000)
        : `Rolled back from v${project.version} to v${historical.version}`;
    const changelog = `Rollback to v${historical.version}: ${reasonText}`;

    await runBatch(c.env.DB, [
      prep(
        c.env.DB,
        `UPDATE projects
         SET version = ?, updated_at = ?
         WHERE id = ? AND deleted_at IS NULL`,
        [historical.version, now, project.id]
      ),
      prep(
        c.env.DB,
        `INSERT INTO project_versions (id, project_id, version, changelog, created_at)
         VALUES (?, ?, ?, ?, ?)`,
        [rollbackEntryId, project.id, historical.version, changelog, now]
      )
    ]);

    const flags = getFeatureFlags(c.env);
    if (flags.webhooks && project.status === "published") {
      await enqueueWebhookEvent(c.env.DB, c.env.WEBHOOK_QUEUE, {
        ownerUserId: project.owner_user_id,
        eventType: "project.released",
        payload: {
          project_id: project.id,
          slug: project.slug,
          title: project.title,
          previous_version: project.version,
          version: historical.version,
          rollback: true,
          changelog
        }
      });
    }

    return c.json(
      {
        rolled_back: true,
        previous_version: project.version,
        active_version: historical.version,
        release_entry: {
          id: rollbackEntryId,
          project_id: project.id,
          version: historical.version,
          changelog,
          created_at: now
        }
      },
      201
    );
  }
);
