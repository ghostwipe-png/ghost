import { Hono } from "hono";
import type { Env } from "../../../env.d";
import type { AuthContext } from "../../../middleware/auth";

export const statusQuotasRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

statusQuotasRoutes.get("/quotas", async (c) => {
  c.header("Cache-Control", "no-store, no-cache, must-revalidate, private");

  const auth = c.get("auth");
  const clientIp =
    c.req.header("CF-Connecting-IP") ??
    c.req.header("X-Forwarded-For")?.split(",")[0]?.trim() ??
    "unknown";

  const minuteBucket = new Date().toISOString().slice(0, 16); // YYYY-MM-DDTHH:MM
  const subjectId = auth ? `user:${auth.user.id}` : `ip:${clientIp}`;
  const quotaKey = `quota:v1:${subjectId}:${minuteBucket}`;

  const defaultLimit = auth ? 120 : 60;
  let used = 0;

  if (c.env.KV) {
    const raw = await c.env.KV.get(quotaKey);
    if (raw) {
      const parsed = Number(raw);
      if (Number.isFinite(parsed) && parsed >= 0) {
        used = Math.trunc(parsed);
      }
    }
  }

  const remaining = Math.max(defaultLimit - used, 0);
  const nextMinuteMs = (Math.floor(Date.now() / 60000) + 1) * 60000;

  return c.json({
    schema: "ghost.status.quotas/v1",
    subject: auth
      ? { type: "authenticated_user", id: auth.user.id, username: auth.user.username }
      : { type: "anonymous_ip", ip: clientIp },
    window: {
      bucket: minuteBucket,
      reset_at: new Date(nextMinuteMs).toISOString(),
      seconds_until_reset: Math.max(Math.ceil((nextMinuteMs - Date.now()) / 1000), 1)
    },
    quota: {
      limit_per_minute: defaultLimit,
      used,
      remaining
    }
  });
});
