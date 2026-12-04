import type { Context, Next } from "hono";
import type { Env } from "../env.d";
import { getSessionCookieName } from "../config/constants";
import { getCookie } from "hono/cookie";
import { hashClientIp } from "../lib/ip";

export const ROOT_SUPER_ADMIN_EMAIL = "opandeleo@gmail.com";

export interface AdminUser {
  id: string;
  username: string;
  email: string;
  display_name?: string | null;
  role: string;
  status: string;
  auth_provider?: string | null;
  admin_granted_by?: string | null;
}

export interface RequireAdminOptions {
  requireStepUp?: boolean;
}

export async function hashIpAddress(
  reqOrHeaders: Request | Headers,
  salt?: string
): Promise<string> {
  const headers = reqOrHeaders instanceof Request ? reqOrHeaders.headers : reqOrHeaders;
  return hashClientIp(headers, salt);
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i++) {
    diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  }
  return diff === 0;
}

export function isSuperAdminEmail(email: string | null | undefined): boolean {
  return (email ?? "").trim().toLowerCase() === ROOT_SUPER_ADMIN_EMAIL;
}

export function hasAuthorizedAdminAccess(user: AdminUser): boolean {
  const email = (user.email ?? "").trim().toLowerCase();
  const provider = (user.auth_provider ?? "").trim().toLowerCase();
  const grantedBy = (user.admin_granted_by ?? "").trim().toLowerCase();

  if (provider !== "google") return false;
  if (user.status !== "active") return false;
  if (user.role !== "admin") return false;

  if (email === ROOT_SUPER_ADMIN_EMAIL) return true;
  return grantedBy === ROOT_SUPER_ADMIN_EMAIL;
}

export function requireAdmin(_options?: RequireAdminOptions) {
  return async (
    c: Context<{
      Bindings: Env;
      Variables: { user?: AdminUser; isSuperAdmin?: boolean };
    }>,
    next: Next
  ) => {
    const cookieName = getSessionCookieName(c.req.url, c.env.ENVIRONMENT);
    const sid = getCookie(c, cookieName) ?? getCookie(c, "ghost_session");
    const isApi = c.req.path.startsWith("/api/");

    if (!sid) {
      return isApi ? c.json({ error: "Authentication required" }, 401) : c.redirect("/admin/login");
    }

    const row = (await c.env.DB.prepare(
      `SELECT u.id, u.username, u.email, u.display_name, u.role,
              COALESCE(u.status, 'active') AS status,
              u.auth_provider, u.admin_granted_by
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.id = ? AND s.expires_at > datetime('now')
       LIMIT 1`
    )
      .bind(sid)
      .first()) as AdminUser | null;

    if (!row) {
      return isApi
        ? c.json({ error: "Invalid or expired session" }, 401)
        : c.redirect("/admin/login");
    }

    if ((row.auth_provider ?? "").toLowerCase() !== "google") {
      return isApi
        ? c.json({ error: "Google OAuth sign-in is required for admin access" }, 403)
        : c.redirect("/admin/login?error=google_only");
    }

    if (row.status !== "active") {
      return isApi
        ? c.json({ error: "Account is suspended or inactive" }, 403)
        : c.redirect("/admin/login?error=account_inactive");
    }

    if (!hasAuthorizedAdminAccess(row)) {
      return isApi
        ? c.json({ error: "Admin access is restricted to authorized accounts" }, 403)
        : c.redirect("/admin/login?error=unauthorized_email");
    }

    c.set("user", row);
    c.set("isSuperAdmin", isSuperAdminEmail(row.email));
    await next();
  };
}

export function requireAdminCsrf() {
  return async (c: Context<{ Bindings: Env }>, next: Next) => {
    const method = c.req.method.toUpperCase();
    if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
      return next();
    }
    const headerToken = c.req.header("x-csrf-token") ?? "";
    const cookieToken = getCookie(c, "__Host-ghost_csrf") ?? getCookie(c, "ghost_csrf") ?? "";
    if (!headerToken || !cookieToken || !timingSafeEqualStr(headerToken, cookieToken)) {
      return c.json({ error: "Invalid CSRF token" }, 403);
    }
    await next();
  };
}

export interface AuditInput {
  actorId: string;
  actorUsername: string;
  action: string;
  targetType: string;
  targetId: string;
  reason?: string | null;
  before?: unknown;
  after?: unknown;
  ipHash?: string | null;
  userAgent?: string | null;
}

export async function recordAdminAudit(db: D1Database, entry: AuditInput): Promise<void> {
  const id = crypto.randomUUID();
  await db
    .prepare(
      `INSERT INTO admin_audit_logs (
        id, actor_id, actor_username, action, target_type, target_id,
        reason, before_json, after_json, ip_hash, user_agent, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
    )
    .bind(
      id,
      entry.actorId,
      entry.actorUsername,
      entry.action,
      entry.targetType,
      entry.targetId,
      entry.reason ?? null,
      entry.before !== undefined ? JSON.stringify(entry.before) : null,
      entry.after !== undefined ? JSON.stringify(entry.after) : null,
      entry.ipHash ?? null,
      entry.userAgent ?? null
    )
    .run()
    .catch(() => {});
}

export async function getRequestClientMeta(c: Context<{ Bindings: Env }>) {
  const ipHash = await hashClientIp(c.req.raw.headers, c.env.IP_HASH_SALT);
  const userAgent = c.req.header("user-agent") ?? null;
  return { ipHash, userAgent };
}
