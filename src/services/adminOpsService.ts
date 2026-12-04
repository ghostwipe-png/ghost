import { recordAdminAudit, type AdminUser } from "../middleware/adminGuard";

export interface AdminProjectActionInput {
  slug: string;
  action: "feature" | "unfeature" | "hide" | "publish" | "archive";
  reason: string;
  ipHash?: string | null;
  userAgent?: string | null;
}

export interface AdminRollbackInput {
  slug: string;
  targetVersion: string;
  reason: string;
  ipHash?: string | null;
  userAgent?: string | null;
}

export interface AdminWebhookReplayInput {
  deliveryId?: string;
  endpointId?: string;
  limit?: number;
  reason: string;
  ipHash?: string | null;
  userAgent?: string | null;
}

export interface AdminQuotaResetInput {
  scopeKey: string;
  reason: string;
  ipHash?: string | null;
  userAgent?: string | null;
}

export async function moderateProjectAsAdmin(
  db: D1Database,
  actor: AdminUser,
  input: AdminProjectActionInput
): Promise<{ id: string; slug: string; status: string; featured: boolean }> {
  const cleanSlug = input.slug.trim().toLowerCase();
  const project = await db
    .prepare(
      `SELECT id, slug, status, COALESCE(featured, 0) AS featured
       FROM projects
       WHERE lower(slug) = ?`
    )
    .bind(cleanSlug)
    .first<{ id: string; slug: string; status: string; featured: number }>();

  if (!project) {
    throw new Error("Project not found");
  }

  let nextStatus = project.status;
  let nextFeatured = Boolean(project.featured);

  switch (input.action) {
    case "feature":
      nextFeatured = true;
      break;
    case "unfeature":
      nextFeatured = false;
      break;
    case "hide":
      nextStatus = "hidden";
      break;
    case "publish":
      nextStatus = "published";
      break;
    case "archive":
      nextStatus = "archived";
      nextFeatured = false;
      break;
  }

  await db
    .prepare(
      `UPDATE projects
       SET status = ?, featured = ?, updated_at = datetime('now')
       WHERE id = ?`
    )
    .bind(nextStatus, nextFeatured ? 1 : 0, project.id)
    .run()
    .catch(async () => {
      await db
        .prepare(`UPDATE projects SET status = ?, updated_at = datetime('now') WHERE id = ?`)
        .bind(nextStatus, project.id)
        .run();
    });

  await recordAdminAudit(db, {
    actorId: actor.id,
    actorUsername: actor.username,
    action: `project.${input.action}`,
    targetType: "project",
    targetId: project.id,
    reason: input.reason,
    before: { status: project.status, featured: Boolean(project.featured) },
    after: { status: nextStatus, featured: nextFeatured },
    ipHash: input.ipHash,
    userAgent: input.userAgent
  });

  return {
    id: project.id,
    slug: project.slug,
    status: nextStatus,
    featured: nextFeatured
  };
}

export async function rollbackProjectReleaseAsAdmin(
  db: D1Database,
  actor: AdminUser,
  input: AdminRollbackInput
): Promise<{ slug: string; version: string }> {
  const cleanSlug = input.slug.trim().toLowerCase();
  const cleanVersion = input.targetVersion.trim();

  const project = await db
    .prepare(`SELECT id, slug, version FROM projects WHERE lower(slug) = ?`)
    .bind(cleanSlug)
    .first<{ id: string; slug: string; version: string }>();

  if (!project) {
    throw new Error("Project not found");
  }

  const release = await db
    .prepare(
      `SELECT id, version, changelog
       FROM releases
       WHERE project_id = ? AND version = ?`
    )
    .bind(project.id, cleanVersion)
    .first<{ id: string; version: string; changelog: string | null }>();

  if (!release) {
    throw new Error("Target release version not found for project");
  }

  const prevVersion = project.version;

  await db
    .prepare(
      `UPDATE projects
       SET version = ?, updated_at = datetime('now')
       WHERE id = ?`
    )
    .bind(release.version, project.id)
    .run();

  await recordAdminAudit(db, {
    actorId: actor.id,
    actorUsername: actor.username,
    action: "project.release_rollback",
    targetType: "project",
    targetId: project.id,
    reason: input.reason,
    before: { slug: project.slug, version: prevVersion },
    after: { slug: project.slug, version: release.version, releaseId: release.id },
    ipHash: input.ipHash,
    userAgent: input.userAgent
  });

  return { slug: project.slug, version: release.version };
}

export async function replayFailedWebhooksAsAdmin(
  db: D1Database,
  actor: AdminUser,
  input: AdminWebhookReplayInput
): Promise<{ queuedCount: number }> {
  const safeLimit = Math.max(1, Math.min(100, Math.floor(input.limit ?? 25)));

  let rows: Array<{ id: string; webhook_id?: string | null }> = [];
  if (input.deliveryId) {
    const single = await db
      .prepare(`SELECT id, webhook_id FROM webhook_deliveries WHERE id = ?`)
      .bind(input.deliveryId.trim())
      .first<{ id: string; webhook_id?: string | null }>()
      .catch(() => null);
    if (single) rows = [single];
  } else if (input.endpointId) {
    const byEp = await db
      .prepare(
        `SELECT id, webhook_id
         FROM webhook_deliveries
         WHERE webhook_id = ? AND status = 'failed'
         ORDER BY created_at DESC
         LIMIT ?`
      )
      .bind(input.endpointId.trim(), safeLimit)
      .all<{ id: string; webhook_id?: string | null }>()
      .catch(() => ({ results: [] }));
    rows = byEp.results ?? [];
  } else {
    const allFailed = await db
      .prepare(
        `SELECT id, webhook_id
         FROM webhook_deliveries
         WHERE status = 'failed'
         ORDER BY created_at DESC
         LIMIT ?`
      )
      .bind(safeLimit)
      .all<{ id: string; webhook_id?: string | null }>()
      .catch(() => ({ results: [] }));
    rows = allFailed.results ?? [];
  }

  let queuedCount = 0;
  for (const row of rows) {
    const updated = await db
      .prepare(
        `UPDATE webhook_deliveries
         SET status = 'pending', next_attempt_at = datetime('now')
         WHERE id = ?`
      )
      .bind(row.id)
      .run()
      .catch(() => null);
    if (updated?.success) queuedCount++;
  }

  await recordAdminAudit(db, {
    actorId: actor.id,
    actorUsername: actor.username,
    action: "webhooks.replay_failed",
    targetType: "webhook_delivery",
    targetId: input.deliveryId || input.endpointId || "batch_failed",
    reason: input.reason,
    after: { queuedCount, requestedLimit: safeLimit },
    ipHash: input.ipHash,
    userAgent: input.userAgent
  });

  return { queuedCount };
}

export async function resetRateQuotaAsAdmin(
  db: D1Database,
  kv: KVNamespace | undefined,
  actor: AdminUser,
  input: AdminQuotaResetInput
): Promise<{ scopeKey: string; kvCleared: boolean; dbCleared: boolean }> {
  const cleanKey = input.scopeKey.trim().slice(0, 160);
  if (!cleanKey) {
    throw new Error("Quota scopeKey is required");
  }

  let kvCleared = false;
  if (kv) {
    await kv.delete(`rate:${cleanKey}`).catch(() => {});
    await kv.delete(`quota:${cleanKey}`).catch(() => {});
    kvCleared = true;
  }

  const dbRes = await db
    .prepare(`DELETE FROM rate_limits WHERE bucket_key = ? OR key = ?`)
    .bind(cleanKey, cleanKey)
    .run()
    .catch(() => null);

  const dbCleared = Boolean(dbRes?.success);

  await recordAdminAudit(db, {
    actorId: actor.id,
    actorUsername: actor.username,
    action: "quota.reset",
    targetType: "rate_quota",
    targetId: cleanKey,
    reason: input.reason,
    after: { kvCleared, dbCleared },
    ipHash: input.ipHash,
    userAgent: input.userAgent
  });

  return { scopeKey: cleanKey, kvCleared, dbCleared };
}
