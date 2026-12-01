import { Hono } from "hono";
import type { Env } from "../../env.d";
import { listNotifications, markAllNotificationsRead } from "../../db/queries/notifications";
import { requireAuth, type AuthContext } from "../../middleware/auth";
import { Layout } from "../../ui/components/Layout";

export const notificationPageRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

notificationPageRoutes.get("/notifications", requireAuth, async (c) => {
  const user = c.get("auth")!.user;
  const items = await listNotifications(c.env.DB, user.id, 50);

  return c.html(
    <Layout title="Notifications — Ghost" user={user} unreadNotifications={0}>
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">Notifications</h1>
            <p className="text-sm text-slate-400">
              Activity across your projects, comments, and follows.
            </p>
          </div>
          <button
            type="button"
            id="mark-all-read-btn"
            className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-800 text-white hover:bg-slate-700"
          >
            Mark All Read
          </button>
        </div>

        <div className="space-y-2.5">
          {items.length ? (
            items.map((n) => (
              <div
                className={`rounded-2xl border p-4 ${
                  n.read_at
                    ? "bg-slate-900/60 border-slate-800/70"
                    : "bg-slate-900 border-emerald-500/30"
                }`}
              >
                <div className="text-sm text-white">{n.type}</div>
                <div className="text-xs text-slate-500 mt-1">{n.created_at}</div>
              </div>
            ))
          ) : (
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 text-sm text-slate-400">
              You are all caught up.
            </div>
          )}
        </div>

        <script
          dangerouslySetInnerHTML={{
            __html: `
              function getCsrfToken() {
                for (const part of document.cookie.split(';')) {
                  const idx = part.indexOf('=');
                  if (idx === -1) continue;
                  const k = part.slice(0, idx).trim();
                  if (k === '__Host-ghost_csrf' || k === 'ghost_csrf') {
                    return decodeURIComponent(part.slice(idx + 1).trim());
                  }
                }
                return '';
              }

              document.getElementById('mark-all-read-btn')?.addEventListener('click', async () => {
                const csrf = getCsrfToken();
                const res = await fetch('/api/v1/notifications/read-all', {
                  method: 'POST',
                  headers: {
                    'X-Requested-With': 'XMLHttpRequest',
                    ...(csrf ? { 'x-csrf-token': csrf } : {})
                  }
                });
                if (res.ok) location.reload();
              });
            `
          }}
        />
      </div>
    </Layout>
  );
});

notificationPageRoutes.post("/notifications/read-all", requireAuth, async (c) => {
  const user = c.get("auth")!.user;
  await markAllNotificationsRead(c.env.DB, user.id, new Date().toISOString());
  return c.json({ ok: true });
});
