import { Hono } from "hono";
import type { Env } from "../../env.d";
import { getUnreadNotificationCount } from "../../db/queries/notifications";
import type { AuthContext } from "../../middleware/auth";
import { Layout } from "../../ui/components/Layout";

export const statusPageRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

statusPageRoutes.get("/status", async (c) => {
  const user = c.get("auth")?.user;
  const unread = user ? await getUnreadNotificationCount(c.env.DB, user.id) : 0;

  let d1Ok = false;
  try {
    await c.env.DB.prepare("SELECT 1 AS ok").first();
    d1Ok = true;
  } catch {
    d1Ok = false;
  }

  let kvOk = false;
  try {
    await c.env.KV.put("ghost:healthcheck", "ok", { expirationTtl: 60 });
    const val = await c.env.KV.get("ghost:healthcheck");
    kvOk = val === "ok";
  } catch {
    kvOk = false;
  }

  const r2Ok = Boolean(c.env.MEDIA_BUCKET);

  const checks = [
    { name: "Cloudflare Worker Runtime", ok: true, detail: "Hono SSR + Edge Isolate active" },
    {
      name: "D1 SQLite Database",
      ok: d1Ok,
      detail: d1Ok ? "Query ping succeeded" : "Database ping failed"
    },
    {
      name: "KV Cache & Rate Limiter",
      ok: kvOk,
      detail: kvOk ? "Read/write roundtrip succeeded" : "KV check failed"
    },
    {
      name: "R2 Media Storage",
      ok: r2Ok,
      detail: r2Ok ? "MEDIA_BUCKET bound" : "MEDIA_BUCKET binding missing"
    }
  ];

  return c.html(
    <Layout title="System Status — Ghost" user={user} unreadNotifications={unread}>
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">System Status</h1>
            <p className="text-sm text-slate-400">
              Live health of Ghost edge bindings and storage layers.
            </p>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-xs font-semibold ${
              d1Ok && kvOk && r2Ok
                ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                : "bg-amber-500/15 text-amber-300 border border-amber-500/30"
            }`}
          >
            {d1Ok && kvOk && r2Ok ? "All Systems Operational" : "Degraded"}
          </span>
        </div>

        <div className="space-y-3">
          {checks.map((item) => (
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 flex items-center justify-between">
              <div>
                <div className="font-medium text-white text-sm">{item.name}</div>
                <div className="text-xs text-slate-400">{item.detail}</div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-lg text-xs font-medium ${
                  item.ok ? "bg-emerald-500/10 text-emerald-400" : "bg-rose-500/10 text-rose-400"
                }`}
              >
                {item.ok ? "Operational" : "Issue"}
              </span>
            </div>
          ))}
        </div>
      </div>
    </Layout>
  );
});
