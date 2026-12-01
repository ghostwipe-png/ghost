import { Hono } from "hono";
import type { Env } from "../../env.d";
import { findUserByUsername } from "../../db/queries/users";
import { listProjectsByOwner } from "../../db/queries/projects";
import { getUnreadNotificationCount } from "../../db/queries/notifications";
import type { AuthContext } from "../../middleware/auth";
import { Layout } from "../../ui/components/Layout";

export const profilePageRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

profilePageRoutes.get("/u/:username", async (c) => {
  const viewer = c.get("auth")?.user;
  const unread = viewer ? await getUnreadNotificationCount(c.env.DB, viewer.id) : 0;
  const profileUser = await findUserByUsername(c.env.DB, c.req.param("username"));

  if (!profileUser) {
    return c.html(
      <Layout title="Profile Not Found — Ghost" user={viewer} unreadNotifications={unread}>
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 text-slate-300">
          User not found.
        </div>
      </Layout>,
      404
    );
  }

  const projects = await listProjectsByOwner(
    c.env.DB,
    profileUser.id,
    viewer?.id === profileUser.id || viewer?.role === "admin"
  );

  return c.html(
    <Layout
      title={`${profileUser.display_name || profileUser.username} — Ghost`}
      user={viewer}
      unreadNotifications={unread}
    >
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white">
              {profileUser.display_name || profileUser.username}
            </h1>
            <div className="text-xs text-slate-400 mt-0.5">
              @{profileUser.username} • {profileUser.role}
            </div>
            {profileUser.bio ? (
              <p className="text-sm text-slate-300 mt-3 max-w-2xl">{profileUser.bio}</p>
            ) : null}
          </div>
          {viewer?.id === profileUser.id ? (
            <a
              href="/settings/keys"
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-800 text-white hover:bg-slate-700"
            >
              Settings &amp; API Keys
            </a>
          ) : null}
        </div>

        <div className="space-y-3">
          <h2 className="text-base font-semibold text-white">Projects ({projects.length})</h2>
          {projects.map((p) => (
            <a
              href={`/projects/${p.slug}`}
              className="block rounded-2xl bg-slate-900 border border-slate-800 p-4 hover:border-slate-600"
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-white">{p.title}</span>
                <span className="text-xs text-slate-400">
                  v{p.version} • {p.status}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1">{p.tagline}</p>
            </a>
          ))}
        </div>
      </div>
    </Layout>
  );
});
