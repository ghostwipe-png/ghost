import { Hono } from "hono";
import type { Env } from "../../env.d";
import { listReports } from "../../db/queries/reports";
import { getUnreadNotificationCount } from "../../db/queries/notifications";
import { requireAuth, type AuthContext } from "../../middleware/auth";
import { Layout } from "../../ui/components/Layout";

export const adminReportsPageRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

adminReportsPageRoutes.get("/admin/reports", requireAuth, async (c) => {
  const user = c.get("auth")!.user;
  const unread = await getUnreadNotificationCount(c.env.DB, user.id);

  if (user.role !== "moderator" && user.role !== "admin") {
    return c.html(
      <Layout title="Forbidden — Ghost" user={user} unreadNotifications={unread}>
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 text-rose-300">
          Moderator or admin access required.
        </div>
      </Layout>,
      403
    );
  }

  const reports = await listReports(c.env.DB, { status: "pending", limit: 50 });

  return c.html(
    <Layout title="Reports Queue — Ghost Admin" user={user} unreadNotifications={unread}>
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Moderation Reports</h1>
          <p className="text-sm text-slate-400">
            Review and resolve pending user-submitted reports.
          </p>
        </div>

        <div className="space-y-3">
          {reports.length ? (
            reports.map((r) => (
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold text-white">
                    {r.target_type} • {r.reason}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    ID: {r.target_id} • Status: {r.status}
                  </div>
                  {r.note ? <div className="text-xs text-slate-300 mt-1">{r.note}</div> : null}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onclick={`window.resolveReport('${r.id}', 'dismissed')`}
                    className="px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-800 text-slate-300 hover:bg-slate-700"
                  >
                    Dismiss
                  </button>
                  <button
                    type="button"
                    onclick={`window.resolveReport('${r.id}', 'actioned')`}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400"
                  >
                    Take Action
                  </button>
                </div>
              </div>
            ))
          ) : (
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 text-sm text-slate-400">
              No pending reports in the queue.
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

              window.resolveReport = async function (id, status) {
                const csrf = getCsrfToken();
                const res = await fetch('/api/admin/reports/' + id, {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                    ...(csrf ? { 'x-csrf-token': csrf } : {})
                  },
                  body: JSON.stringify({ status })
                });
                if (!res.ok) return window.ghostToast('Failed to update report', true);
                location.reload();
              };
            `
          }}
        />
      </div>
    </Layout>
  );
});
