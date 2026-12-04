import { Hono } from "hono";
import type { Env } from "../../env.d";
import {
  hashIpAddress,
  recordAdminAudit,
  requireAdmin,
  type AdminUser
} from "../../middleware/adminGuard";
import {
  getPlatformControls,
  getRecentAuditLogs,
  updatePlatformControl,
  updateUserPolicy,
  type PlatformControlKey
} from "../../services/adminService";
import {
  moderateProjectAsAdmin,
  replayFailedWebhooksAsAdmin,
  resetRateQuotaAsAdmin,
  rollbackProjectReleaseAsAdmin
} from "../../services/adminOpsService";
import {
  createBoardAnnouncement,
  createOrOpenForumThread,
  listBoardAnnouncements,
  listForumThreadsForAdmin,
  listReviewsForAdmin,
  listUsersForAdmin,
  moderateForumThread,
  revokeUserSessionsByUsername,
  toggleAnnouncementPin,
  toCsv,
  type UserFilterStatus
} from "../../services/adminSectionService";

export type AdminEnv = Env & {
  CACHE_KV?: KVNamespace;
  ADMIN_STEPUP_TOKEN?: string;
};

const VALID_ROLES = new Set(["user", "moderator", "admin"]);
const VALID_STATUSES = new Set(["active", "suspended", "banned"]);
const VALID_USER_FILTERS = new Set<UserFilterStatus>(["all", "active", "suspended", "banned"]);
const VALID_ANNOUNCEMENT_CATEGORIES = new Set(["announcement", "notification", "alert"]);
const VALID_CONTROLS = new Set<PlatformControlKey>([
  "registrations_enabled",
  "publishing_enabled",
  "webhooks_enabled",
  "strict_rate_limits"
]);
const VALID_PROJECT_ACTIONS = new Set(["feature", "unfeature", "hide", "publish", "archive"]);

export const adminApiRoutes = new Hono<{
  Bindings: AdminEnv;
  Variables: { user?: AdminUser; isSuperAdmin?: boolean };
}>();

adminApiRoutes.use("*", requireAdmin());

adminApiRoutes.get("/users", async (c) => {
  const rawStatus = (c.req.query("status") || "all").toLowerCase() as UserFilterStatus;
  const statusFilter: UserFilterStatus = VALID_USER_FILTERS.has(rawStatus) ? rawStatus : "all";
  const query = c.req.query("q") || "";
  const rawLimit = Number(c.req.query("limit") || "100");
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(250, Math.floor(rawLimit))) : 100;

  const users = await listUsersForAdmin(c.env.DB, statusFilter, query, limit);
  return c.json({ users, filter: statusFilter });
});

adminApiRoutes.get("/announcements", async (c) => {
  const announcements = await listBoardAnnouncements(c.env.DB, 50);
  return c.json({ announcements });
});

adminApiRoutes.post("/announcements", requireAdmin({ requireStepUp: true }), async (c) => {
  const actor = c.get("user") as AdminUser;

  let body: {
    title?: unknown;
    body?: unknown;
    category?: unknown;
    pinned?: unknown;
  };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON payload" }, 400);
  }

  const title = typeof body.title === "string" ? body.title.trim() : "";
  const messageBody = typeof body.body === "string" ? body.body.trim() : "";
  const rawCategory = typeof body.category === "string" ? body.category.trim() : "announcement";
  const category = VALID_ANNOUNCEMENT_CATEGORIES.has(rawCategory)
    ? (rawCategory as "announcement" | "notification" | "alert")
    : "announcement";
  const pinned = Boolean(body.pinned);

  if (!title || title.length > 160) {
    return c.json({ error: "Title between 1 and 160 characters is required" }, 400);
  }
  if (!messageBody || messageBody.length > 2000) {
    return c.json({ error: "Message body between 1 and 2000 characters is required" }, 400);
  }

  const ipHash = await hashIpAddress(c.req.raw.headers, c.env.IP_HASH_SALT);
  const userAgent = c.req.header("user-agent");

  const created = await createBoardAnnouncement(c.env.DB, actor, {
    title,
    body: messageBody,
    category,
    pinned,
    ipHash,
    userAgent
  });

  return c.json({ ok: true, announcement: created }, 201);
});

adminApiRoutes.post("/announcements/:id/pin", requireAdmin({ requireStepUp: true }), async (c) => {
  const actor = c.get("user") as AdminUser;
  const announcementId = c.req.param("id")?.trim();
  if (!announcementId) {
    return c.json({ error: "Invalid announcement id" }, 400);
  }

  let body: { pinned?: unknown };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON payload" }, 400);
  }

  const ipHash = await hashIpAddress(c.req.raw.headers, c.env.IP_HASH_SALT);
  const userAgent = c.req.header("user-agent");

  await toggleAnnouncementPin(c.env.DB, actor, announcementId, Boolean(body.pinned), {
    ipHash,
    userAgent
  });

  return c.json({ ok: true, id: announcementId, pinned: Boolean(body.pinned) });
});

adminApiRoutes.get("/reviews", async (c) => {
  const rawLimit = Number(c.req.query("limit") || "50");
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(200, Math.floor(rawLimit))) : 50;
  const reviews = await listReviewsForAdmin(c.env.DB, limit);
  return c.json({ reviews });
});

adminApiRoutes.get("/forums", async (c) => {
  const threads = await listForumThreadsForAdmin(c.env.DB, 50);
  return c.json({ threads });
});

adminApiRoutes.post("/forums", requireAdmin({ requireStepUp: true }), async (c) => {
  const actor = c.get("user") as AdminUser;

  let body: {
    title?: unknown;
    body?: unknown;
    category?: unknown;
    pinned?: unknown;
  };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON payload" }, 400);
  }

  const title = typeof body.title === "string" ? body.title.trim() : "";
  const threadBody = typeof body.body === "string" ? body.body.trim() : "";
  const category =
    typeof body.category === "string" && body.category.trim().length > 0
      ? body.category.trim().slice(0, 48)
      : "general";
  const pinned = Boolean(body.pinned);

  if (!title || title.length > 160) {
    return c.json({ error: "Discussion title between 1 and 160 characters is required" }, 400);
  }
  if (!threadBody || threadBody.length > 4000) {
    return c.json({ error: "Discussion body between 1 and 4000 characters is required" }, 400);
  }

  const ipHash = await hashIpAddress(c.req.raw.headers, c.env.IP_HASH_SALT);
  const userAgent = c.req.header("user-agent");

  const thread = await createOrOpenForumThread(c.env.DB, actor, {
    title,
    body: threadBody,
    category,
    pinned,
    ipHash,
    userAgent
  });

  return c.json({ ok: true, thread }, 201);
});

adminApiRoutes.post("/forums/:id/moderate", requireAdmin({ requireStepUp: true }), async (c) => {
  const actor = c.get("user") as AdminUser;
  const threadId = c.req.param("id")?.trim();
  if (!threadId) {
    return c.json({ error: "Invalid thread id" }, 400);
  }

  let body: { is_pinned?: unknown; is_open?: unknown; reason?: unknown };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON payload" }, 400);
  }

  const ipHash = await hashIpAddress(c.req.raw.headers, c.env.IP_HASH_SALT);
  const userAgent = c.req.header("user-agent");

  await moderateForumThread(
    c.env.DB,
    actor,
    threadId,
    {
      is_pinned: typeof body.is_pinned === "boolean" ? body.is_pinned : undefined,
      is_open: typeof body.is_open === "boolean" ? body.is_open : undefined,
      reason: typeof body.reason === "string" ? body.reason.trim() : undefined
    },
    { ipHash, userAgent }
  );

  return c.json({ ok: true, id: threadId });
});

adminApiRoutes.get("/controls", async (c) => {
  const controls = await getPlatformControls(c.env.DB);
  return c.json({ controls });
});

adminApiRoutes.post("/controls", requireAdmin({ requireStepUp: true }), async (c) => {
  const actor = c.get("user") as AdminUser;

  let body: { key?: unknown; enabled?: unknown; reason?: unknown };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON payload" }, 400);
  }

  const key = typeof body.key === "string" ? (body.key as PlatformControlKey) : "";
  const enabled = typeof body.enabled === "boolean" ? body.enabled : body.enabled === "true";
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";

  if (!key || !VALID_CONTROLS.has(key)) {
    return c.json({ error: "Invalid platform control key" }, 400);
  }
  if (reason.length < 3 || reason.length > 500) {
    return c.json({ error: "Reason between 3 and 500 characters is required" }, 400);
  }

  const ipHash = await hashIpAddress(c.req.raw.headers, c.env.IP_HASH_SALT);
  const userAgent = c.req.header("user-agent");

  const control = await updatePlatformControl(c.env.DB, actor, {
    key,
    enabled,
    reason,
    ipHash,
    userAgent
  });

  return c.json({ ok: true, control });
});

adminApiRoutes.get("/audit", async (c) => {
  const rawLimit = Number(c.req.query("limit") || "50");
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(200, Math.floor(rawLimit))) : 50;
  const logs = await getRecentAuditLogs(c.env.DB, limit);
  return c.json({ logs });
});

adminApiRoutes.get("/export/:kind", async (c) => {
  const kind = c.req.param("kind");
  if (kind === "users") {
    const users = await listUsersForAdmin(c.env.DB, "all", "", 1000);
    const csv = toCsv(
      [
        "id",
        "username",
        "email",
        "display_name",
        "role",
        "status",
        "admin_granted_by",
        "created_at"
      ],
      users as unknown as Array<Record<string, unknown>>
    );
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="ghost-users-${Date.now()}.csv"`
      }
    });
  }

  if (kind === "audit") {
    const logs = await getRecentAuditLogs(c.env.DB, 1000);
    const csv = toCsv(
      ["action", "actor_username", "target_type", "target_id", "reason", "created_at"],
      logs as unknown as Array<Record<string, unknown>>
    );
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="ghost-audit-${Date.now()}.csv"`
      }
    });
  }

  return c.json({ error: "Unsupported export type" }, 400);
});

adminApiRoutes.post("/users/policy", requireAdmin({ requireStepUp: true }), async (c) => {
  const actor = c.get("user") as AdminUser;

  let body: {
    target_username?: unknown;
    role?: unknown;
    status?: unknown;
    reason?: unknown;
    revoke_sessions?: unknown;
  };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON payload" }, 400);
  }

  const targetUsername =
    typeof body.target_username === "string" ? body.target_username.trim() : "";
  const role = typeof body.role === "string" ? body.role : "";
  const status = typeof body.status === "string" ? body.status : "";
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  const revokeSessions = body.revoke_sessions !== false;

  if (!targetUsername || targetUsername.length > 64) {
    return c.json({ error: "Valid target_username is required" }, 400);
  }
  if (!VALID_ROLES.has(role)) {
    return c.json({ error: "Invalid role" }, 400);
  }
  if (!VALID_STATUSES.has(status)) {
    return c.json({ error: "Invalid status" }, 400);
  }
  if (reason.length < 3 || reason.length > 500) {
    return c.json({ error: "Reason between 3 and 500 characters is required" }, 400);
  }

  const ipHash = await hashIpAddress(c.req.raw.headers, c.env.IP_HASH_SALT);
  const userAgent = c.req.header("user-agent");

  try {
    const updated = await updateUserPolicy(c.env.DB, c.env.CACHE_KV, actor, {
      targetUsername,
      role: role as "user" | "moderator" | "admin",
      status: status as "active" | "suspended" | "banned",
      reason,
      revokeSessions,
      ipHash,
      userAgent
    });
    return c.json({ ok: true, user: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update user policy";
    return c.json({ error: message }, 400);
  }
});

adminApiRoutes.post(
  "/users/:username/revoke-sessions",
  requireAdmin({ requireStepUp: true }),
  async (c) => {
    const actor = c.get("user") as AdminUser;
    const username = c.req.param("username")?.trim();
    if (!username) {
      return c.json({ error: "Invalid username" }, 400);
    }

    let body: { reason?: unknown };
    try {
      body = await c.req.json();
    } catch {
      body = {};
    }

    const reason =
      typeof body.reason === "string" && body.reason.trim().length >= 3
        ? body.reason.trim().slice(0, 500)
        : "Admin forced session logout";

    const ipHash = await hashIpAddress(c.req.raw.headers, c.env.IP_HASH_SALT);
    const userAgent = c.req.header("user-agent");

    try {
      const revoked = await revokeUserSessionsByUsername(c.env.DB, actor, username, reason, {
        ipHash,
        userAgent
      });
      return c.json({ ok: true, username, revoked });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to revoke sessions";
      return c.json({ error: message }, 400);
    }
  }
);

adminApiRoutes.post("/projects/action", requireAdmin({ requireStepUp: true }), async (c) => {
  const actor = c.get("user") as AdminUser;

  let body: { slug?: unknown; action?: unknown; reason?: unknown };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON payload" }, 400);
  }

  const slug = typeof body.slug === "string" ? body.slug.trim() : "";
  const action = typeof body.action === "string" ? body.action : "";
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";

  if (!slug || slug.length > 120) {
    return c.json({ error: "Valid project slug is required" }, 400);
  }
  if (!VALID_PROJECT_ACTIONS.has(action)) {
    return c.json({ error: "Invalid project action" }, 400);
  }
  if (reason.length < 3 || reason.length > 500) {
    return c.json({ error: "Reason between 3 and 500 characters is required" }, 400);
  }

  const ipHash = await hashIpAddress(c.req.raw.headers, c.env.IP_HASH_SALT);
  const userAgent = c.req.header("user-agent");

  try {
    const project = await moderateProjectAsAdmin(c.env.DB, actor, {
      slug,
      action: action as "feature" | "unfeature" | "hide" | "publish" | "archive",
      reason,
      ipHash,
      userAgent
    });
    return c.json({ ok: true, project });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update project";
    return c.json({ error: message }, 400);
  }
});

adminApiRoutes.post("/releases/rollback", requireAdmin({ requireStepUp: true }), async (c) => {
  const actor = c.get("user") as AdminUser;

  let body: { slug?: unknown; target_version?: unknown; reason?: unknown };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON payload" }, 400);
  }

  const slug = typeof body.slug === "string" ? body.slug.trim() : "";
  const targetVersion = typeof body.target_version === "string" ? body.target_version.trim() : "";
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";

  if (!slug || !targetVersion) {
    return c.json({ error: "slug and target_version are required" }, 400);
  }
  if (reason.length < 3 || reason.length > 500) {
    return c.json({ error: "Reason between 3 and 500 characters is required" }, 400);
  }

  const ipHash = await hashIpAddress(c.req.raw.headers, c.env.IP_HASH_SALT);
  const userAgent = c.req.header("user-agent");

  try {
    const rolledBack = await rollbackProjectReleaseAsAdmin(c.env.DB, actor, {
      slug,
      targetVersion,
      reason,
      ipHash,
      userAgent
    });
    return c.json({ ok: true, release: rolledBack });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to rollback release";
    return c.json({ error: message }, 400);
  }
});

adminApiRoutes.post("/webhooks/replay", requireAdmin({ requireStepUp: true }), async (c) => {
  const actor = c.get("user") as AdminUser;

  let body: {
    delivery_id?: unknown;
    endpoint_id?: unknown;
    limit?: unknown;
    reason?: unknown;
  };
  try {
    body = await c.req.json();
  } catch {
    body = {};
  }

  const deliveryId = typeof body.delivery_id === "string" ? body.delivery_id.trim() : undefined;
  const endpointId = typeof body.endpoint_id === "string" ? body.endpoint_id.trim() : undefined;
  const rawLimit = typeof body.limit === "number" ? body.limit : Number(body.limit || "25");
  const reason =
    typeof body.reason === "string" && body.reason.trim().length >= 3
      ? body.reason.trim().slice(0, 500)
      : "Admin webhook replay";

  const ipHash = await hashIpAddress(c.req.raw.headers, c.env.IP_HASH_SALT);
  const userAgent = c.req.header("user-agent");

  const result = await replayFailedWebhooksAsAdmin(c.env.DB, actor, {
    deliveryId,
    endpointId,
    limit: Number.isFinite(rawLimit) ? rawLimit : 25,
    reason,
    ipHash,
    userAgent
  });

  return c.json({ ok: true, ...result });
});

adminApiRoutes.post("/quotas/reset", requireAdmin({ requireStepUp: true }), async (c) => {
  const actor = c.get("user") as AdminUser;

  let body: { scope_key?: unknown; reason?: unknown };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON payload" }, 400);
  }

  const scopeKey = typeof body.scope_key === "string" ? body.scope_key.trim() : "";
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";

  if (!scopeKey) {
    return c.json({ error: "scope_key is required" }, 400);
  }
  if (reason.length < 3 || reason.length > 500) {
    return c.json({ error: "Reason between 3 and 500 characters is required" }, 400);
  }

  const ipHash = await hashIpAddress(c.req.raw.headers, c.env.IP_HASH_SALT);
  const userAgent = c.req.header("user-agent");

  try {
    const result = await resetRateQuotaAsAdmin(c.env.DB, c.env.CACHE_KV, actor, {
      scopeKey,
      reason,
      ipHash,
      userAgent
    });
    return c.json({ ok: true, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to reset rate quota";
    return c.json({ error: message }, 400);
  }
});

adminApiRoutes.post("/cache/purge", requireAdmin({ requireStepUp: true }), async (c) => {
  const actor = c.get("user") as AdminUser;

  let body: { namespace?: unknown; reason?: unknown };
  try {
    body = await c.req.json();
  } catch {
    body = {};
  }

  const namespace =
    typeof body.namespace === "string" && body.namespace.trim().length > 0
      ? body.namespace.trim().slice(0, 64)
      : "all";
  const reason =
    typeof body.reason === "string" && body.reason.trim().length >= 3
      ? body.reason.trim().slice(0, 500)
      : "Admin cache purge";

  let purgedKeys = 0;
  if (c.env.CACHE_KV) {
    const prefix = namespace === "all" ? "" : `${namespace}:`;
    const listed = await c.env.CACHE_KV.list({ prefix: prefix || undefined, limit: 100 });
    for (const k of listed.keys) {
      await c.env.CACHE_KV.delete(k.name);
      purgedKeys++;
    }
  }

  const ipHash = await hashIpAddress(c.req.raw.headers, c.env.IP_HASH_SALT);
  const userAgent = c.req.header("user-agent");

  await recordAdminAudit(c.env.DB, {
    actorId: actor.id,
    actorUsername: actor.username,
    action: "cache.purge",
    targetType: "cache_namespace",
    targetId: namespace,
    reason,
    after: { purgedKeys },
    ipHash,
    userAgent
  });

  return c.json({ ok: true, namespace, purgedKeys });
});
