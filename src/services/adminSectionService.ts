import type { AdminUser } from "../middleware/adminGuard";
import { recordAdminAudit } from "../middleware/adminGuard";

export type UserFilterStatus = "all" | "active" | "suspended" | "banned";

export interface AdminUserRow {
  id: string;
  username: string;
  email: string;
  display_name: string | null;
  role: string;
  status: string;
  auth_provider: string | null;
  admin_granted_by: string | null;
  created_at: string;
}

export interface BoardAnnouncementRow {
  id: string;
  title: string;
  body: string;
  category: string;
  pinned: number;
  is_active: number;
  created_by: string;
  created_at: string;
}

export interface ForumThreadRow {
  id: string;
  title: string;
  body: string;
  category: string;
  is_open: number;
  is_pinned: number;
  is_hidden?: number;
  author_username: string;
  created_at: string;
  updated_at: string;
}

export async function listUsersForAdmin(
  db: D1Database,
  filterStatus: UserFilterStatus = "all",
  search = "",
  limit = 100
): Promise<AdminUserRow[]> {
  const safeLimit = Math.max(1, Math.min(250, Math.floor(limit)));
  const conditions: string[] = [];
  const params: Array<string | number> = [];

  if (filterStatus === "active") {
    conditions.push(`COALESCE(status, 'active') = 'active' AND banned_at IS NULL`);
  } else if (filterStatus === "suspended") {
    conditions.push(`COALESCE(status, 'active') = 'suspended'`);
  } else if (filterStatus === "banned") {
    conditions.push(`(COALESCE(status, 'active') = 'banned' OR banned_at IS NOT NULL)`);
  }

  const trimmed = search.trim().toLowerCase();
  if (trimmed) {
    conditions.push(
      `(lower(username) LIKE ? OR lower(email) LIKE ? OR lower(COALESCE(display_name, '')) LIKE ?)`
    );
    const like = `%${trimmed}%`;
    params.push(like, like, like);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  params.push(safeLimit);

  const res = await db
    .prepare(
      `SELECT id, username, email, display_name, role,
              COALESCE(status, 'active') AS status,
              auth_provider, admin_granted_by, created_at
       FROM users
       ${whereClause}
       ORDER BY created_at DESC
       LIMIT ?`
    )
    .bind(...params)
    .all<AdminUserRow>()
    .catch(() => ({ results: [] }));

  return res.results ?? [];
}

export async function listBoardAnnouncements(
  db: D1Database,
  limit = 30
): Promise<BoardAnnouncementRow[]> {
  const res = await db
    .prepare(
      `SELECT id, title, body, category, pinned, is_active, created_by, created_at
       FROM board_announcements
       ORDER BY pinned DESC, created_at DESC
       LIMIT ?`
    )
    .bind(Math.max(1, Math.min(100, limit)))
    .all<BoardAnnouncementRow>()
    .catch(() => ({ results: [] }));

  return res.results ?? [];
}

export async function createBoardAnnouncement(
  db: D1Database,
  actor: AdminUser,
  input: {
    title: string;
    body: string;
    category?: "announcement" | "notification" | "alert";
    pinned?: boolean;
    ipHash?: string | null;
    userAgent?: string | null;
  }
) {
  const id = crypto.randomUUID();
  const category = input.category ?? "announcement";
  const pinned = input.pinned ? 1 : 0;

  await db
    .prepare(
      `INSERT INTO board_announcements (id, title, body, category, pinned, is_active, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, 1, ?, datetime('now'))`
    )
    .bind(id, input.title, input.body, category, pinned, actor.username)
    .run();

  await recordAdminAudit(db, {
    actorId: actor.id,
    actorUsername: actor.username,
    action: "board.announcement_create",
    targetType: "board_announcement",
    targetId: id,
    reason: input.title,
    after: { title: input.title, category, pinned: Boolean(pinned) },
    ipHash: input.ipHash,
    userAgent: input.userAgent
  });

  return { id, title: input.title, body: input.body, category, pinned: Boolean(pinned) };
}

export async function toggleAnnouncementPin(
  db: D1Database,
  actor: AdminUser,
  announcementId: string,
  pinned: boolean,
  meta?: { ipHash?: string | null; userAgent?: string | null }
): Promise<void> {
  await db
    .prepare(`UPDATE board_announcements SET pinned = ? WHERE id = ?`)
    .bind(pinned ? 1 : 0, announcementId)
    .run();

  await recordAdminAudit(db, {
    actorId: actor.id,
    actorUsername: actor.username,
    action: pinned ? "board.announcement_pin" : "board.announcement_unpin",
    targetType: "board_announcement",
    targetId: announcementId,
    reason: pinned ? "Pinned announcement to board" : "Unpinned announcement",
    after: { pinned },
    ipHash: meta?.ipHash,
    userAgent: meta?.userAgent
  });
}

export async function listReviewsForAdmin(db: D1Database, limit = 50) {
  const res = await db
    .prepare(
      `SELECT *
       FROM reviews
       ORDER BY created_at DESC
       LIMIT ?`
    )
    .bind(Math.max(1, Math.min(200, limit)))
    .all<Record<string, unknown>>()
    .catch(() => ({ results: [] }));

  return res.results ?? [];
}

export async function listForumThreadsForAdmin(
  db: D1Database,
  limit = 50
): Promise<ForumThreadRow[]> {
  const res = await db
    .prepare(
      `SELECT id, title, body, category, is_open, is_pinned, author_username, created_at, updated_at
       FROM forum_threads
       ORDER BY is_pinned DESC, updated_at DESC
       LIMIT ?`
    )
    .bind(Math.max(1, Math.min(200, limit)))
    .all<ForumThreadRow>()
    .catch(() => ({ results: [] }));

  return res.results ?? [];
}

export async function createOrOpenForumThread(
  db: D1Database,
  actor: AdminUser,
  input: {
    title: string;
    body: string;
    category?: string;
    pinned?: boolean;
    ipHash?: string | null;
    userAgent?: string | null;
  }
) {
  const id = crypto.randomUUID();
  const category = input.category?.trim() || "general";
  const pinned = input.pinned ? 1 : 0;

  await db
    .prepare(
      `INSERT INTO forum_threads (id, title, body, category, is_open, is_pinned, author_username, created_at, updated_at)
       VALUES (?, ?, ?, ?, 1, ?, ?, datetime('now'), datetime('now'))`
    )
    .bind(id, input.title, input.body, category, pinned, actor.username)
    .run();

  await recordAdminAudit(db, {
    actorId: actor.id,
    actorUsername: actor.username,
    action: "forum.thread_open",
    targetType: "forum_thread",
    targetId: id,
    reason: input.title,
    after: { title: input.title, category, is_open: true },
    ipHash: input.ipHash,
    userAgent: input.userAgent
  });

  return { id, title: input.title, category, is_open: true };
}

export async function moderateForumThread(
  db: D1Database,
  actor: AdminUser,
  threadId: string,
  patch: { is_pinned?: boolean; is_open?: boolean; reason?: string },
  meta?: { ipHash?: string | null; userAgent?: string | null }
): Promise<void> {
  const sets: string[] = [`updated_at = datetime('now')`];
  const binds: unknown[] = [];

  if (typeof patch.is_pinned === "boolean") {
    sets.push("is_pinned = ?");
    binds.push(patch.is_pinned ? 1 : 0);
  }
  if (typeof patch.is_open === "boolean") {
    sets.push("is_open = ?");
    binds.push(patch.is_open ? 1 : 0);
  }

  binds.push(threadId);
  await db
    .prepare(`UPDATE forum_threads SET ${sets.join(", ")} WHERE id = ?`)
    .bind(...binds)
    .run();

  await recordAdminAudit(db, {
    actorId: actor.id,
    actorUsername: actor.username,
    action: "forum.thread_moderate",
    targetType: "forum_thread",
    targetId: threadId,
    reason: patch.reason ?? "Updated thread state",
    after: {
      is_pinned: patch.is_pinned,
      is_open: patch.is_open
    },
    ipHash: meta?.ipHash,
    userAgent: meta?.userAgent
  });
}

export async function revokeUserSessionsByUsername(
  db: D1Database,
  actor: AdminUser,
  username: string,
  reason: string,
  meta?: { ipHash?: string | null; userAgent?: string | null }
): Promise<number> {
  const target = await db
    .prepare(`SELECT id, username FROM users WHERE lower(username) = lower(?) LIMIT 1`)
    .bind(username)
    .first<{ id: string; username: string }>();

  if (!target) {
    throw new Error("User not found");
  }

  const deleted = await db
    .prepare(`DELETE FROM sessions WHERE user_id = ?`)
    .bind(target.id)
    .run()
    .catch(() => ({ meta: { changes: 0 } }));

  const changes = Number(deleted?.meta?.changes ?? 0);

  await recordAdminAudit(db, {
    actorId: actor.id,
    actorUsername: actor.username,
    action: "user.sessions_revoked",
    targetType: "user",
    targetId: target.id,
    reason,
    after: { username: target.username, sessionsRevoked: changes },
    ipHash: meta?.ipHash,
    userAgent: meta?.userAgent
  });

  return changes;
}

export function toCsv(headers: string[], rows: Array<Record<string, unknown>>): string {
  const escapeCell = (val: unknown) => {
    const str = val == null ? "" : String(val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const lines = [headers.join(",")];
  for (const row of rows) {
    lines.push(headers.map((h) => escapeCell(row[h])).join(","));
  }
  return lines.join("\r\n");
}
