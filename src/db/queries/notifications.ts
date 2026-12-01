import type { D1Database } from "@cloudflare/workers-types";
import type { NotificationRecord, NotificationType } from "../../types/models";
import { executeStmt, queryMany, queryOne } from "../client";

export async function insertNotification(
  db: D1Database,
  input: {
    id: string;
    userId: string;
    type: NotificationType;
    actorId: string | null;
    targetType: string;
    targetId: string;
    payload: Record<string, unknown>;
    now: string;
  }
): Promise<void> {
  await executeStmt(
    db,
    `INSERT INTO notifications (id, user_id, type, actor_id, target_type, target_id, payload_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.id,
      input.userId,
      input.type,
      input.actorId,
      input.targetType,
      input.targetId,
      JSON.stringify(input.payload),
      input.now
    ]
  );
}

export async function getUnreadNotificationCount(db: D1Database, userId: string): Promise<number> {
  const row = await queryOne<{ cnt: number }>(
    db,
    "SELECT COUNT(*) AS cnt FROM notifications WHERE user_id = ? AND read_at IS NULL",
    [userId]
  );
  return row?.cnt ?? 0;
}

export async function listNotifications(
  db: D1Database,
  userId: string,
  limit = 40
): Promise<NotificationRecord[]> {
  return queryMany<NotificationRecord>(
    db,
    "SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT ?",
    [userId, limit]
  );
}

export async function markNotificationRead(
  db: D1Database,
  notificationId: string,
  userId: string,
  now: string
): Promise<void> {
  await executeStmt(
    db,
    "UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ? AND read_at IS NULL",
    [now, notificationId, userId]
  );
}

export async function markAllNotificationsRead(
  db: D1Database,
  userId: string,
  now: string
): Promise<void> {
  await executeStmt(
    db,
    "UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL",
    [now, userId]
  );
}
