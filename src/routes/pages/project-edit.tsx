import { Hono } from "hono";
import type { Env } from "../../env.d";
import { findProjectBySlug } from "../../db/queries/projects";
import { getUnreadNotificationCount } from "../../db/queries/notifications";
import { requireAuth, type AuthContext } from "../../middleware/auth";
import { Layout } from "../../ui/components/Layout";

export const projectEditPageRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

projectEditPageRoutes.get("/projects/:slug/edit", requireAuth, async (c) => {
  const user = c.get("auth")!.user;
  const unread = await getUnreadNotificationCount(c.env.DB, user.id);
  const project = await findProjectBySlug(c.env.DB, c.req.param("slug"));

  if (!project) {
    return c.html(
      <Layout title="Not Found — Ghost" user={user} unreadNotifications={unread}>
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 text-slate-300">
          Project not found.
        </div>
      </Layout>,
      404
    );
  }

  if (project.owner_user_id !== user.id && user.role !== "admin") {
    return c.html(
      <Layout title="Forbidden — Ghost" user={user} unreadNotifications={unread}>
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 text-rose-300">
          You do not own this project.
        </div>
      </Layout>,
      403
    );
  }

  return c.html(
    <Layout title={`Edit ${project.title} — Ghost`} user={user} unreadNotifications={unread}>
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Edit Project</h1>
          <p className="text-sm text-slate-400">
            Update metadata, release version, visibility, or documentation.
          </p>
        </div>

        <form
          id="edit-project-form"
          className="rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Title</label>
              <input
                id="e-title"
                value={project.title}
                required
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Category</label>
              <select
                id="e-category"
                value={project.category}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
              >
                <option value="developer-tools">Developer Tools</option>
                <option value="web-apps">Web Apps</option>
                <option value="cli-tools">CLI Tools</option>
                <option value="apis-sdks">APIs &amp; SDKs</option>
                <option value="databases">Databases</option>
                <option value="security">Security</option>
                <option value="ai-ml">AI &amp; ML</option>
                <option value="general">General</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Tagline</label>
            <input
              id="e-tagline"
              value={project.tagline}
              required
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Version</label>
              <input
                id="e-version"
                value={project.version}
                required
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Visibility</label>
              <select
                id="e-visibility"
                value={project.visibility}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
              >
                <option value="public">Public</option>
                <option value="unlisted">Unlisted</option>
                <option value="private">Private</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Status</label>
              <select
                id="e-status"
                value={project.status}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
              >
                <option value="published">Published</option>
                <option value="draft">Draft</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Description (Markdown)
            </label>
            <textarea
              id="e-desc"
              rows={10}
              required
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm font-mono text-white"
            >
              {project.description}
            </textarea>
          </div>

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              id="delete-project-btn"
              className="px-4 py-2 rounded-xl text-xs font-medium bg-rose-500/15 text-rose-300 border border-rose-500/30 hover:bg-rose-500/25"
            >
              Delete Project
            </button>
            <button
              type="submit"
              className="px-6 py-2.5 rounded-xl text-sm font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400"
            >
              Save Changes
            </button>
          </div>
        </form>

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

              document.getElementById('edit-project-form').addEventListener('submit', async (e) => {
                e.preventDefault();
                const csrf = getCsrfToken();
                const res = await fetch('/api/v1/projects/${project.id}', {
                  method: 'PATCH',
                  headers: {
                    'Content-Type': 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                    ...(csrf ? { 'x-csrf-token': csrf } : {})
                  },
                  body: JSON.stringify({
                    title: document.getElementById('e-title').value.trim().slice(0, 140),
                    category: document.getElementById('e-category').value,
                    tagline: document.getElementById('e-tagline').value.trim().slice(0, 140),
                    version: document.getElementById('e-version').value.trim() || '1.0.0',
                    visibility: document.getElementById('e-visibility').value,
                    status: document.getElementById('e-status').value,
                    description: document.getElementById('e-desc').value.trim().slice(0, 45000)
                  })
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) return window.ghostToast(data?.error?.message || 'Update failed', true);
                location.href = '/projects/' + (data.project?.slug || '${project.slug}');
              });

              document.getElementById('delete-project-btn').addEventListener('click', async () => {
                if (!confirm('Delete this project permanently?')) return;
                const csrf = getCsrfToken();
                const res = await fetch('/api/v1/projects/${project.id}', {
                  method: 'DELETE',
                  headers: {
                    'X-Requested-With': 'XMLHttpRequest',
                    ...(csrf ? { 'x-csrf-token': csrf } : {})
                  }
                });
                if (!res.ok) return window.ghostToast('Delete failed', true);
                location.href = '/studio';
              });
            `
          }}
        />
      </div>
    </Layout>
  );
});
