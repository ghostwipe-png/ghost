import { Hono } from "hono";
import type { Env } from "../../env.d";
import { findUserByUsername, toPublicUser } from "../../db/queries/users";
import { listProjectsByOwner } from "../../db/queries/projects";
import { listBookmarkedProjects } from "../../db/queries/bookmarks";
import { getFollowCounts, isFollowingUser } from "../../db/queries/follows";
import {
  getUnreadNotificationCount,
  listNotifications,
  markAllNotificationsRead
} from "../../db/queries/notifications";
import { listApiKeysForUser } from "../../db/queries/api-keys";
import { notFound } from "../../lib/errors";
import { nowIso } from "../../lib/time";
import { requireAuth, type AuthContext } from "../../middleware/auth";
import { Layout } from "../../ui/components/Layout";
import { ProjectCard } from "../../ui/components/ProjectCard";
import { FollowButton } from "../../ui/components/FollowButton";

export const accountPageRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

accountPageRoutes.get("/u/:username", async (c) => {
  const profileUser = await findUserByUsername(c.env.DB, c.req.param("username"));
  if (!profileUser) throw notFound("Profile not found");

  const viewer = c.get("auth")?.user ?? null;
  const unread = viewer ? await getUnreadNotificationCount(c.env.DB, viewer.id) : 0;
  const projects = await listProjectsByOwner(c.env.DB, profileUser.id, false);
  const counts = await getFollowCounts(c.env.DB, profileUser.id);
  const following = viewer ? await isFollowingUser(c.env.DB, viewer.id, profileUser.id) : false;
  const pub = toPublicUser(profileUser);

  return c.html(
    <Layout
      title={`${pub.display_name} (@${pub.username}) — Ghost`}
      user={viewer}
      unreadNotifications={unread}
    >
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">{pub.display_name}</h1>
          <div className="text-sm text-slate-400">
            @{pub.username} • Reputation {pub.reputation}
          </div>
          {pub.bio && <p className="text-sm text-slate-300 mt-2 max-w-2xl">{pub.bio}</p>}
          <div className="flex gap-4 text-xs text-slate-400 mt-3">
            <span>{counts.followers} followers</span>
            <span>{counts.following} following</span>
            <span>{projects.length} public projects</span>
          </div>
        </div>
        {viewer && viewer.id !== pub.id && (
          <FollowButton username={pub.username} following={following} />
        )}
      </div>

      <h2 className="text-xl font-semibold text-white mb-4">Published Projects</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {projects.map((p) => (
          <ProjectCard project={p} />
        ))}
      </div>
    </Layout>
  );
});

accountPageRoutes.get("/bookmarks", requireAuth, async (c) => {
  const viewer = c.get("auth")!.user;
  const unread = await getUnreadNotificationCount(c.env.DB, viewer.id);
  const items = await listBookmarkedProjects(c.env.DB, viewer.id);

  return c.html(
    <Layout title="Bookmarks — Ghost" user={viewer} unreadNotifications={unread}>
      <h1 className="text-2xl font-bold text-white mb-6">Bookmarked Projects</h1>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {items.map((p) => (
          <ProjectCard project={p} />
        ))}
      </div>
    </Layout>
  );
});

accountPageRoutes.get("/notifications", requireAuth, async (c) => {
  const viewer = c.get("auth")!.user;
  const items = await listNotifications(c.env.DB, viewer.id, 40);
  await markAllNotificationsRead(c.env.DB, viewer.id, nowIso());

  return c.html(
    <Layout title="Notifications — Ghost" user={viewer} unreadNotifications={0}>
      <h1 className="text-2xl font-bold text-white mb-6">Notifications</h1>
      <div className="space-y-2.5">
        {items.length === 0 ? (
          <p className="text-sm text-slate-500">No notifications yet.</p>
        ) : (
          items.map((n) => (
            <div className="rounded-xl bg-slate-900 border border-slate-800 p-4 flex items-center justify-between text-sm">
              <span className="text-slate-200">
                <strong className="text-emerald-400">{n.type}</strong> on {n.target_type}
              </span>
              <span className="text-xs text-slate-500">
                {n.created_at.slice(0, 16).replace("T", " ")}
              </span>
            </div>
          ))
        )}
      </div>
    </Layout>
  );
});

accountPageRoutes.get("/settings/keys", requireAuth, async (c) => {
  const viewer = c.get("auth")!.user;
  const unread = await getUnreadNotificationCount(c.env.DB, viewer.id);
  const keys = await listApiKeysForUser(c.env.DB, viewer.id);

  return c.html(
    <Layout title="API Keys — Ghost" user={viewer} unreadNotifications={unread}>
      <div className="max-w-3xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Personal API Keys</h1>
          <p className="text-sm text-slate-400">
            Authenticate REST API requests with Bearer ghost_pat_... tokens.
          </p>
        </div>

        <form
          id="create-key-form"
          className="rounded-2xl bg-slate-900 border border-slate-800 p-5 flex flex-wrap gap-3 items-end"
        >
          <div className="flex-1 min-w-[200px]">
            <label className="block text-xs font-medium text-slate-300 mb-1">Key Name</label>
            <input
              id="key-name"
              required
              placeholder="CI Release Bot"
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Scope</label>
            <select
              id="key-scope"
              className="rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
            >
              <option value="projects:read">projects:read</option>
              <option value="projects:write">projects:write</option>
              <option value="profile:read">profile:read</option>
            </select>
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl text-sm font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400"
          >
            Generate Key
          </button>
        </form>

        <div
          id="new-key-banner"
          className="hidden rounded-xl bg-emerald-950/60 border border-emerald-700 p-4 text-xs font-mono text-emerald-200 break-all"
        />

        <div className="space-y-2">
          {keys.map((k) => (
            <div className="rounded-xl bg-slate-900 border border-slate-800 p-4 flex items-center justify-between text-sm">
              <div>
                <div className="font-medium text-white">{k.name}</div>
                <div className="text-xs text-slate-400 font-mono">{k.scopes_json}</div>
              </div>
              <span className="text-xs text-slate-500">
                {k.revoked_at ? "Revoked" : `Created ${k.created_at.slice(0, 10)}`}
              </span>
            </div>
          ))}
        </div>

        <script
          dangerouslySetInnerHTML={{
            __html: `
              document.getElementById('create-key-form').addEventListener('submit', async (e) => {
                e.preventDefault();
                const name = document.getElementById('key-name').value;
                const scope = document.getElementById('key-scope').value;
                const res = await fetch('/api/v1/keys', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
                  body: JSON.stringify({ name, scopes: [scope] })
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) return window.ghostToast(data.error || 'Could not create key', true);
                const banner = document.getElementById('new-key-banner');
                banner.classList.remove('hidden');
                banner.textContent = 'Copy your key now (shown once): ' + data.api_key;
              });
            `
          }}
        />
      </div>
    </Layout>
  );
});
