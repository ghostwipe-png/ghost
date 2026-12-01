import { Hono } from "hono";
import type { Env } from "../../../env.d";
import {
  getUnreadNotificationCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead
} from "../../../db/queries/notifications";
import { nowIso } from "../../../lib/time";
import { requireAuth, type AuthContext } from "../../../middleware/auth";

export const notificationsRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

notificationsRoutes.get("/", requireAuth, async (c) => {
  const auth = c.get("auth")!;
  const items = await listNotifications(c.env.DB, auth.user.id, 40);
  return c.json({ items });
});

notificationsRoutes.get("/unread_count", requireAuth, async (c) => {
  const auth = c.get("auth")!;
  const count = await getUnreadNotificationCount(c.env.DB, auth.user.id);
  return c.json({ unread_count: count });
});

notificationsRoutes.post("/:id/read", requireAuth, async (c) => {
  const auth = c.get("auth")!;
  await markNotificationRead(c.env.DB, c.req.param("id"), auth.user.id, nowIso());
  return c.json({ ok: true });
});

notificationsRoutes.post("/read-all", requireAuth, async (c) => {
  const auth = c.get("auth")!;
  await markAllNotificationsRead(c.env.DB, auth.user.id, nowIso());
  return c.json({ ok: true });
});
