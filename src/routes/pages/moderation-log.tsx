import { Hono } from "hono";
import type { Env } from "../../env.d";
import { listAuditLog } from "../../db/queries/reports";
import { getUnreadNotificationCount } from "../../db/queries/notifications";
import { requireAuth, type AuthContext } from "../../middleware/auth";
import { Layout } from "../../ui/components/Layout";

export const moderationLogPageRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

moderationLogPageRoutes.get("/moderation-log", (c) => {
  return c.redirect("/moderation/log", 302);
});

moderationLogPageRoutes.get("/moderation/log", requireAuth, async (c) => {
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

  const logs = await listAuditLog(c.env.DB, 50);

  return c.html(
    <Layout title="Moderation Log — Ghost" user={user} unreadNotifications={unread}>
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Moderation &amp; Audit Log</h1>
          <p className="text-sm text-slate-400">
            Recent administrative and moderation actions recorded in D1.
          </p>
        </div>

        <div className="space-y-2.5">
          {logs.length ? (
            logs.map((entry) => (
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span className="font-semibold text-emerald-400">{entry.action}</span>
                  <span>{entry.created_at}</span>
                </div>
                <div className="text-sm text-white mt-1">
                  Target: {entry.target_type} ({entry.target_id})
                </div>
                {entry.reason ? (
                  <div className="text-xs text-slate-400 mt-0.5">{entry.reason}</div>
                ) : null}
              </div>
            ))
          ) : (
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 text-sm text-slate-400">
              No audit log entries recorded yet.
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
});
