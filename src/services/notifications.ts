import type { D1Database } from "@cloudflare/workers-types";
import { insertNotification } from "../db/queries/notifications";
import { randomUuid } from "../lib/crypto";
import { nowIso } from "../lib/time";
import type { NotificationType } from "../types/models";

export async function notifyUser(
  db: D1Database,
  input: {
    recipientUserId: string;
    actorUserId: string | null;
    type: NotificationType;
    targetType: string;
    targetId: string;
    payload?: Record<string, unknown>;
  }
): Promise<void> {
  if (input.actorUserId && input.actorUserId === input.recipientUserId) {
    return; // Do not notify self on own actions
  }
  await insertNotification(db, {
    id: randomUuid(),
    userId: input.recipientUserId,
    type: input.type,
    actorId: input.actorUserId,
    targetType: input.targetType,
    targetId: input.targetId,
    payload: input.payload ?? {},
    now: nowIso()
  });
}
