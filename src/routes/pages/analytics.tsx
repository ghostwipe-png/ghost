import { Hono } from "hono";
import type { Env } from "../../env.d";
import { listProjectsByOwner } from "../../db/queries/projects";
import { getUnreadNotificationCount } from "../../db/queries/notifications";
import { requireAuth, type AuthContext } from "../../middleware/auth";
import { Layout } from "../../ui/components/Layout";

export const analyticsPageRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

analyticsPageRoutes.get("/analytics", requireAuth, async (c) => {
  const user = c.get("auth")!.user;
  const unread = await getUnreadNotificationCount(c.env.DB, user.id);
  const projects = await listProjectsByOwner(c.env.DB, user.id, true);

  const totalViews = projects.reduce((acc, p) => acc + (p.view_count || 0), 0);
  const totalLikes = projects.reduce((acc, p) => acc + (p.like_count || 0), 0);

  return c.html(
    <Layout title="Analytics — Ghost" user={user} unreadNotifications={unread}>
      <div className="max-w-5xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Creator Analytics</h1>
          <p className="text-sm text-slate-400">
            Aggregated views, likes, and release breakdown across your projects.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5">
            <div className="text-xs text-slate-400">Projects</div>
            <div className="text-2xl font-bold text-white mt-1">{projects.length}</div>
          </div>
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5">
            <div className="text-xs text-slate-400">Total Views</div>
            <div className="text-2xl font-bold text-emerald-400 mt-1">{totalViews}</div>
          </div>
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5">
            <div className="text-xs text-slate-400">Total Likes</div>
            <div className="text-2xl font-bold text-white mt-1">{totalLikes}</div>
          </div>
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-950 text-xs text-slate-400 border-b border-slate-800">
              <tr>
                <th className="py-3 px-4">Project</th>
                <th className="py-3 px-4">Version</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Views</th>
                <th className="py-3 px-4">Likes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {projects.map((p) => (
                <tr>
                  <td className="py-3 px-4">
                    <a
                      href={`/projects/${p.slug}`}
                      className="font-medium text-white hover:text-emerald-400"
                    >
                      {p.title}
                    </a>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-300">v{p.version}</td>
                  <td className="py-3 px-4 text-xs text-slate-400">{p.status}</td>
                  <td className="py-3 px-4 text-xs text-slate-300">{p.view_count}</td>
                  <td className="py-3 px-4 text-xs text-slate-300">{p.like_count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Layout>
  );
});
