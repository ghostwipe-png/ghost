import { Hono } from "hono";
import type { Env } from "../../env.d";
import { getUnreadNotificationCount } from "../../db/queries/notifications";
import { requireAuth, type AuthContext } from "../../middleware/auth";
import { Layout } from "../../ui/components/Layout";

export const projectNewPageRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

projectNewPageRoutes.get("/projects/new", requireAuth, async (c) => {
  const user = c.get("auth")!.user;
  const unread = await getUnreadNotificationCount(c.env.DB, user.id);

  return c.html(
    <Layout title="New Project — Ghost" user={user} unreadNotifications={unread}>
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">Create Project</h1>
            <p className="text-sm text-slate-400">
              Create a new project entry or use Creator Studio for GitHub imports.
            </p>
          </div>
          <a href="/studio/new" className="text-xs text-emerald-400 hover:underline">
            Open GitHub Importer →
          </a>
        </div>

        <form
          id="new-project-form"
          className="rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Title</label>
              <input
                id="p-title"
                required
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Category</label>
              <select
                id="p-category"
                defaultValue="developer-tools"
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
              id="p-tagline"
              required
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Version</label>
              <input
                id="p-version"
                defaultValue="1.0.0"
                required
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Visibility</label>
              <select
                id="p-visibility"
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
                id="p-status"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
              >
                <option value="published">Published</option>
                <option value="draft">Draft</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Tags (comma-separated)
            </label>
            <input
              id="p-tags"
              placeholder="hono, d1, typescript"
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Description (Markdown)
            </label>
            <textarea
              id="p-desc"
              rows={8}
              required
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm font-mono text-white"
            />
          </div>

          <button
            type="submit"
            className="px-6 py-2.5 rounded-xl text-sm font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400"
          >
            Publish Project
          </button>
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

              document.getElementById('new-project-form').addEventListener('submit', async (e) => {
                e.preventDefault();
                const title = document.getElementById('p-title').value.trim().slice(0, 140);
                const tagline = (document.getElementById('p-tagline').value.trim() || title).slice(0, 140);
                const description = (document.getElementById('p-desc').value.trim() || tagline).slice(0, 45000);
                const tags = document.getElementById('p-tags').value.split(',').map(s => s.trim().toLowerCase()).filter(Boolean).slice(0, 12);
                const csrf = getCsrfToken();

                const res = await fetch('/api/v1/projects', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                    ...(csrf ? { 'x-csrf-token': csrf } : {})
                  },
                  body: JSON.stringify({
                    title,
                    category: document.getElementById('p-category').value,
                    tagline,
                    version: document.getElementById('p-version').value.trim() || '1.0.0',
                    visibility: document.getElementById('p-visibility').value,
                    status: document.getElementById('p-status').value,
                    tech_tags: tags,
                    description
                  })
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) return window.ghostToast(data?.error?.message || 'Could not create project', true);
                location.href = '/projects/' + data.project.slug;
              });
            `
          }}
        />
      </div>
    </Layout>
  );
});
