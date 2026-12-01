import { Hono } from "hono";
import type { Env } from "../../env.d";
import { listBookmarkedProjects } from "../../db/queries/bookmarks";
import { getUnreadNotificationCount } from "../../db/queries/notifications";
import { requireAuth, type AuthContext } from "../../middleware/auth";
import { Layout } from "../../ui/components/Layout";

export const bookmarksPageRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

bookmarksPageRoutes.get("/bookmarks", requireAuth, async (c) => {
  const user = c.get("auth")!.user;
  const unread = await getUnreadNotificationCount(c.env.DB, user.id);
  const items = await listBookmarkedProjects(c.env.DB, user.id);

  return c.html(
    <Layout title="Bookmarks — Ghost" user={user} unreadNotifications={unread}>
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Saved Bookmarks</h1>
          <p className="text-sm text-slate-400">Projects bookmarked to your Ghost account.</p>
        </div>

        <div className="space-y-3">
          {items.length ? (
            items.map((p) => (
              <a
                href={`/projects/${p.slug}`}
                className="block rounded-2xl bg-slate-900 border border-slate-800 p-4 hover:border-emerald-500/40"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">{p.title}</span>
                  <span className="text-xs text-slate-400">
                    {p.category} • v{p.version}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-1">{p.tagline}</p>
              </a>
            ))
          ) : (
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 text-sm text-slate-400">
              No bookmarks yet. Browse{" "}
              <a href="/projects" className="text-emerald-400 hover:underline">
                projects
              </a>{" "}
              to save builds.
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
});
