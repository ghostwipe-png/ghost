import { Hono } from "hono";
import type { Env } from "../../../env.d";
import { getFeatureFlags } from "../../../config/feature-flags";
import { prep } from "../../../db/client";
import { findProjectById } from "../../../db/queries/projects";
import { runBatch } from "../../../db/transactions";
import { randomUuid } from "../../../lib/crypto";
import { badRequest, conflict, forbidden, notFound } from "../../../lib/errors";
import { nowIso } from "../../../lib/time";
import { requireAuth, requireScope, type AuthContext } from "../../../middleware/auth";
import { enqueueWebhookEvent } from "../../../services/webhook-delivery";

interface CachedIdempotentRelease {
  status: 201;
  body: Record<string, unknown>;
}

const SEMVER_OR_TAG_RX = /^[0-9A-Za-z][0-9A-Za-z._+-]{0,31}$/;
const IDEMPOTENCY_KEY_RX = /^[0-9A-Za-z._:-]{8,128}$/;

export const releasesIdempotentRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

releasesIdempotentRoutes.post(
  "/:id/releases/idempotent",
  requireAuth,
  requireScope("projects:write"),
  async (c) => {
    const auth = c.get("auth")!;
    const project = await findProjectById(c.env.DB, c.req.param("id"));
    if (!project) throw notFound("Project not found");

    if (project.owner_user_id !== auth.user.id && auth.user.role !== "admin") {
      throw forbidden("Only the project owner can publish a release");
    }

    const body = (await c.req.json().catch(() => null)) as {
      version?: string;
      changelog?: string;
      publish?: boolean;
      idempotency_key?: string;
    } | null;

    const rawKey = (c.req.header("Idempotency-Key") ?? body?.idempotency_key ?? "").trim();

    if (!rawKey || !IDEMPOTENCY_KEY_RX.test(rawKey)) {
      throw badRequest(
        "Valid Idempotency-Key header or idempotency_key field (8-128 chars) is required"
      );
    }

    const cacheKey = `idempotency:release:v1:${project.id}:${rawKey}`;

    if (c.env.KV) {
      const existing = await c.env.KV.get<CachedIdempotentRelease>(cacheKey, "json");
      if (existing) {
        c.header("X-Idempotency-Replayed", "true");
        return c.json(existing.body, existing.status);
      }
    }

    const nextVersion =
      typeof body?.version === "string" ? body.version.trim().replace(/^v/i, "") : "";
    if (!nextVersion || !SEMVER_OR_TAG_RX.test(nextVersion)) {
      throw badRequest("Valid version string is required (e.g. 1.2.0)");
    }

    if (nextVersion === project.version) {
      throw conflict(`Project is already on version ${nextVersion}`);
    }

    const changelog =
      typeof body?.changelog === "string" && body.changelog.trim().length > 0
        ? body.changelog.trim().slice(0, 8000)
        : `Release ${nextVersion}`;

    const now = nowIso();
    const versionId = randomUuid();
    const shouldPublish = body?.publish === true && project.status !== "published";
    const nextStatus = shouldPublish ? "published" : project.status;
    const nextPublishedAt = shouldPublish && !project.published_at ? now : project.published_at;

    await runBatch(c.env.DB, [
      prep(
        c.env.DB,
        `UPDATE projects
         SET version = ?, status = ?, published_at = ?, updated_at = ?
         WHERE id = ? AND deleted_at IS NULL`,
        [nextVersion, nextStatus, nextPublishedAt, now, project.id]
      ),
      prep(
        c.env.DB,
        `INSERT INTO project_versions (id, project_id, version, changelog, created_at)
         VALUES (?, ?, ?, ?, ?)`,
        [versionId, project.id, nextVersion, changelog, now]
      )
    ]);

    const flags = getFeatureFlags(c.env);
    if (flags.webhooks && nextStatus === "published") {
      await enqueueWebhookEvent(c.env.DB, c.env.WEBHOOK_QUEUE, {
        ownerUserId: project.owner_user_id,
        eventType: "project.released",
        payload: {
          project_id: project.id,
          slug: project.slug,
          title: project.title,
          previous_version: project.version,
          version: nextVersion,
          changelog,
          idempotency_key: rawKey
        }
      });
    }

    const responseBody = {
      idempotent: true,
      idempotency_key: rawKey,
      release: {
        id: versionId,
        project_id: project.id,
        version: nextVersion,
        changelog,
        created_at: now
      },
      status: nextStatus
    };

    if (c.env.KV) {
      const record: CachedIdempotentRelease = {
        status: 201,
        body: responseBody
      };
      await c.env.KV.put(cacheKey, JSON.stringify(record), {
        expirationTtl: 24 * 3600
      });
    }

    c.header("X-Idempotency-Replayed", "false");
    return c.json(responseBody, 201);
  }
);
