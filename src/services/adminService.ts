import { recordAdminAudit, ROOT_SUPER_ADMIN_EMAIL, type AdminUser } from "../middleware/adminGuard";

export type PlatformControlKey =
  "registrations_enabled" | "publishing_enabled" | "webhooks_enabled" | "strict_rate_limits";

export interface UpdateUserPolicyInput {
  targetUsername: string;
  role: "user" | "moderator" | "admin";
  status: "active" | "suspended" | "banned";
  reason: string;
  revokeSessions?: boolean;
  ipHash?: string | null;
  userAgent?: string | null;
}

export interface UpdatePlatformControlInput {
  key: PlatformControlKey;
  enabled: boolean;
  reason: string;
  ipHash?: string | null;
  userAgent?: string | null;
}

export async function getAdminStats(db: D1Database) {
  const [usersRow, projectsRow, reportsRow, webhooksRow, auditRow] = await Promise.all([
    db.prepare(`SELECT COUNT(*) AS cnt FROM users`).first<{ cnt: number }>(),
    db.prepare(`SELECT COUNT(*) AS cnt FROM projects`).first<{ cnt: number }>(),
    db
      .prepare(`SELECT COUNT(*) AS cnt FROM reports WHERE status = 'pending'`)
      .first<{ cnt: number }>()
      .catch(() => ({ cnt: 0 })),
    db
      .prepare(`SELECT COUNT(*) AS cnt FROM webhook_deliveries WHERE status = 'failed'`)
      .first<{ cnt: number }>()
      .catch(() => ({ cnt: 0 })),
    db
      .prepare(`SELECT COUNT(*) AS cnt FROM admin_audit_logs`)
      .first<{ cnt: number }>()
      .catch(() => ({ cnt: 0 }))
  ]);

  return {
    usersCount: Number(usersRow?.cnt ?? 0),
    projectsCount: Number(projectsRow?.cnt ?? 0),
    openReportsCount: Number(reportsRow?.cnt ?? 0),
    failedWebhooksCount: Number(webhooksRow?.cnt ?? 0),
    auditCount: Number(auditRow?.cnt ?? 0)
  };
}

export async function getRecentAuditLogs(db: D1Database, limit = 20) {
  const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)));
  const res = await db
    .prepare(
      `SELECT id, actor_username, action, target_type, target_id, reason, created_at
       FROM admin_audit_logs
       ORDER BY created_at DESC
       LIMIT ?`
    )
    .bind(safeLimit)
    .all<{
      id: string;
      actor_username: string;
      action: string;
      target_type: string;
      target_id: string;
      reason: string | null;
      created_at: string;
    }>()
    .catch(() => ({ results: [] }));

  return res.results ?? [];
}

export async function getPlatformControls(db: D1Database) {
  const res = await db
    .prepare(
      `SELECT control_key, enabled, reason, updated_by, updated_at
       FROM platform_controls
       ORDER BY control_key ASC`
    )
    .all<{
      control_key: string;
      enabled: number;
      reason: string | null;
      updated_by: string | null;
      updated_at: string;
    }>()
    .catch(() => ({ results: [] }));

  return (res.results ?? []).map((r) => ({
    key: r.control_key,
    enabled: Boolean(r.enabled),
    reason: r.reason,
    updated_by: r.updated_by,
    updated_at: r.updated_at
  }));
}

export async function updateUserPolicy(
  db: D1Database,
  kv: KVNamespace | undefined,
  actor: AdminUser,
  input: UpdateUserPolicyInput
) {
  const cleanUsername = input.targetUsername.trim().toLowerCase();
  const target = await db
    .prepare(
      `SELECT id, username, email, role, COALESCE(status, 'active') AS status, admin_granted_by
       FROM users
       WHERE lower(username) = ?`
    )
    .bind(cleanUsername)
    .first<{
      id: string;
      username: string;
      email: string;
      role: string;
      status: string;
      admin_granted_by: string | null;
    }>();

  if (!target) {
    throw new Error("Target user not found");
  }

  const actorIsSuperAdmin = (actor.email ?? "").trim().toLowerCase() === ROOT_SUPER_ADMIN_EMAIL;
  const targetIsSuperAdmin = (target.email ?? "").trim().toLowerCase() === ROOT_SUPER_ADMIN_EMAIL;

  if (targetIsSuperAdmin && (input.role !== "admin" || input.status !== "active")) {
    throw new Error(`Root super admin (${ROOT_SUPER_ADMIN_EMAIL}) cannot be demoted or suspended`);
  }

  if ((input.role === "admin" || target.role === "admin") && !actorIsSuperAdmin) {
    throw new Error(`Only ${ROOT_SUPER_ADMIN_EMAIL} can grant or revoke admin access`);
  }

  const nextGrantedBy = input.role === "admin" ? ROOT_SUPER_ADMIN_EMAIL : null;

  await db
    .prepare(
      `UPDATE users
       SET role = ?, status = ?, admin_granted_by = ?, updated_at = datetime('now')
       WHERE id = ?`
    )
    .bind(input.role, input.status, nextGrantedBy, target.id)
    .run();

  if (input.revokeSessions !== false) {
    await db
      .prepare(`DELETE FROM sessions WHERE user_id = ?`)
      .bind(target.id)
      .run()
      .catch(() => {});

    if (kv) {
      await kv.put(`revoked_user:${target.id}`, String(Date.now()), {
        expirationTtl: 60 * 60 * 24 * 7
      });
    }
  }

  await recordAdminAudit(db, {
    actorId: actor.id,
    actorUsername: actor.username,
    action: "user.policy_update",
    targetType: "user",
    targetId: target.id,
    reason: input.reason,
    before: {
      username: target.username,
      role: target.role,
      status: target.status,
      admin_granted_by: target.admin_granted_by
    },
    after: {
      username: target.username,
      role: input.role,
      status: input.status,
      admin_granted_by: nextGrantedBy,
      sessionsRevoked: input.revokeSessions !== false
    },
    ipHash: input.ipHash,
    userAgent: input.userAgent
  });

  return {
    id: target.id,
    username: target.username,
    role: input.role,
    status: input.status,
    admin_granted_by: nextGrantedBy
  };
}

export async function updatePlatformControl(
  db: D1Database,
  actor: AdminUser,
  input: UpdatePlatformControlInput
) {
  const beforeRow = await db
    .prepare(`SELECT control_key, enabled, reason FROM platform_controls WHERE control_key = ?`)
    .bind(input.key)
    .first<{ control_key: string; enabled: number; reason: string | null }>()
    .catch(() => null);

  await db
    .prepare(
      `INSERT INTO platform_controls (control_key, enabled, reason, updated_by, updated_at)
       VALUES (?, ?, ?, ?, datetime('now'))
       ON CONFLICT(control_key) DO UPDATE SET
         enabled = excluded.enabled,
         reason = excluded.reason,
         updated_by = excluded.updated_by,
         updated_at = datetime('now')`
    )
    .bind(input.key, input.enabled ? 1 : 0, input.reason, actor.username)
    .run();

  await recordAdminAudit(db, {
    actorId: actor.id,
    actorUsername: actor.username,
    action: "control.toggle",
    targetType: "platform_control",
    targetId: input.key,
    reason: input.reason,
    before: beforeRow ? { enabled: Boolean(beforeRow.enabled), reason: beforeRow.reason } : null,
    after: { enabled: input.enabled, reason: input.reason },
    ipHash: input.ipHash,
    userAgent: input.userAgent
  });

  return {
    key: input.key,
    enabled: input.enabled,
    reason: input.reason
  };
}
