import { Hono } from "hono";
import type { Env } from "../../env.d";
import { listProjectsByOwner } from "../../db/queries/projects";
import { getUnreadNotificationCount } from "../../db/queries/notifications";
import { getUserGitHubConnection, type GitHubRepoSummary } from "../api/v1/github-repos";
import { requireAuth, type AuthContext } from "../../middleware/auth";
import { Layout } from "../../ui/components/Layout";

export const studioPageRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

studioPageRoutes.get("/studio", requireAuth, async (c) => {
  const user = c.get("auth")!.user;
  const unread = await getUnreadNotificationCount(c.env.DB, user.id);
  const mine = await listProjectsByOwner(c.env.DB, user.id, true);
  const ghConn = await getUserGitHubConnection(c.env.KV, user.id);

  return c.html(
    <Layout title="Creator Studio — Ghost" user={user} unreadNotifications={unread}>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Creator Studio</h1>
          <p className="text-sm text-slate-400">
            Manage drafts, published releases, versions, and GitHub imports.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <a
            href="/studio/new#github-repos-panel"
            className="px-3.5 py-2 rounded-xl text-xs font-medium bg-slate-800 text-slate-200 hover:bg-slate-700"
          >
            {ghConn ? `GitHub (@${ghConn.login})` : "Connect GitHub"}
          </a>
          <a
            href="/studio/new"
            className="px-4 py-2 rounded-xl text-sm font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400"
          >
            + New Project
          </a>
        </div>
      </div>

      <div className="space-y-3">
        {mine.map((p) => (
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 flex items-center justify-between gap-4">
            <div>
              <a
                href={`/projects/${p.slug}`}
                className="font-semibold text-white hover:text-emerald-400"
              >
                {p.title}
              </a>
              <div className="text-xs text-slate-400 mt-0.5">
                {p.status} • {p.visibility} • v{p.version} • ♥ {p.like_count}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <a
                href={`/projects/${p.slug}/edit`}
                className="px-3 py-1.5 rounded-lg text-xs bg-slate-950 text-slate-300 border border-slate-700 hover:border-slate-500"
              >
                Edit
              </a>
              <a
                href={`/projects/${p.slug}`}
                className="px-3 py-1.5 rounded-lg text-xs bg-slate-800 text-slate-200 hover:bg-slate-700"
              >
                Open
              </a>
            </div>
          </div>
        ))}
      </div>
    </Layout>
  );
});

studioPageRoutes.get("/studio/new", requireAuth, async (c) => {
  const user = c.get("auth")!.user;
  const unread = await getUnreadNotificationCount(c.env.DB, user.id);
  const ghConn = await getUserGitHubConnection(c.env.KV, user.id);

  let initialRepos: GitHubRepoSummary[] = [];
  if (ghConn) {
    const cached = await c.env.KV.get(`github:repos:${user.id}`);
    if (cached) {
      try {
        initialRepos = JSON.parse(cached) as GitHubRepoSummary[];
      } catch {
        initialRepos = [];
      }
    }
  }

  return c.html(
    <Layout title="New Project — Ghost Studio" user={user} unreadNotifications={unread}>
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Publish a Project</h1>
          <p className="text-sm text-slate-400">
            Connect GitHub to browse your repositories, import by URL, or fill out metadata
            manually.
          </p>
        </div>

        {/* Connected GitHub Repositories Section */}
        <section
          id="github-repos-panel"
          className="rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-white">GitHub Repositories</h2>
              <p className="text-xs text-slate-400">
                {ghConn
                  ? `Connected as @${ghConn.login}. Select a repository to fill the studio form or publish directly.`
                  : "Connect your GitHub account to view and import your repositories."}
              </p>
            </div>
            {ghConn ? (
              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  @{ghConn.login}
                </span>
                <button
                  type="button"
                  id="gh-sync-repos-btn"
                  className="px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-800 text-white hover:bg-slate-700"
                >
                  Sync Repos
                </button>
                <button
                  type="button"
                  id="gh-disconnect-btn"
                  className="px-3 py-1.5 rounded-xl text-xs font-medium bg-rose-500/10 text-rose-300 border border-rose-500/20 hover:bg-rose-500/20"
                >
                  Disconnect
                </button>
              </div>
            ) : null}
          </div>

          {!ghConn ? (
            <form id="gh-connect-form" className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                id="gh-connect-login"
                placeholder="GitHub username (e.g. ghostwipe-png)"
                required
                className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
              />
              <input
                type="password"
                id="gh-connect-token"
                placeholder="Optional GitHub PAT (for private repos)"
                className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-sm font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400"
              >
                Connect GitHub
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="search"
                  id="gh-repo-search"
                  placeholder="Filter connected repos by name, language, or description..."
                  className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
                />
                <div id="gh-repo-status" className="self-center text-xs text-slate-400">
                  {initialRepos.length} cached repo{initialRepos.length === 1 ? "" : "s"}
                </div>
              </div>

              <div id="gh-repos-list" className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {initialRepos.map((repo) => (
                  <div
                    data-gh-filter={`${repo.name} ${repo.full_name} ${repo.language ?? ""} ${repo.description ?? ""}`.toLowerCase()}
                    className="rounded-xl bg-slate-950 border border-slate-800 p-4 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 mb-1">
                        <span className="font-mono text-emerald-400 truncate">
                          {repo.full_name}
                        </span>
                        <span>{repo.private ? "Private" : "Public"}</span>
                      </div>
                      <div className="font-semibold text-white text-sm">{repo.name}</div>
                      <p className="text-xs text-slate-400 mt-1 line-clamp-2">
                        {repo.description || "No repository description."}
                      </p>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-slate-800/80 text-xs">
                      <div className="text-slate-400 flex items-center gap-2.5">
                        {repo.language ? <span>{repo.language}</span> : null}
                        <span>★ {repo.stargazers_count}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          data-use-repo-url={repo.html_url}
                          className="gh-use-repo-btn px-2.5 py-1 rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700"
                        >
                          Load Draft
                        </button>
                        <button
                          type="button"
                          data-publish-name={repo.name}
                          data-publish-tagline={repo.description || repo.name}
                          data-publish-url={repo.html_url}
                          data-publish-lang={repo.language || ""}
                          className="gh-publish-repo-btn px-2.5 py-1 rounded-lg font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400"
                        >
                          Publish
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Direct GitHub URL Import Bar */}
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 flex flex-wrap gap-3 items-end">
          <div className="flex-1 min-w-[220px]">
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Import from GitHub URL
            </label>
            <input
              id="gh-import-url"
              type="url"
              placeholder="https://github.com/owner/repo"
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
            />
          </div>
          <button
            type="button"
            id="gh-import-url-btn"
            className="px-4 py-2 rounded-xl text-sm font-medium bg-slate-800 text-white hover:bg-slate-700"
          >
            Import Repo
          </button>
        </div>

        {/* Project Metadata Form */}
        <form
          id="create-project-form"
          className="rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Title</label>
              <input
                id="proj-title"
                name="title"
                required
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label
                htmlFor="proj-category"
                className="block text-xs font-medium text-slate-300 mb-1"
              >
                Category
              </label>
              <select
                id="proj-category"
                name="category"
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
              id="proj-tagline"
              name="tagline"
              required
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Version</label>
              <input
                id="proj-version"
                name="version"
                defaultValue="1.0.0"
                required
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Visibility</label>
              <select
                id="proj-visibility"
                name="visibility"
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
                id="proj-status"
                name="status"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
              >
                <option value="published">Published</option>
                <option value="draft">Draft</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Repo URL</label>
              <input
                id="proj-repo"
                name="repo_url"
                type="url"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Demo URL</label>
              <input
                id="proj-demo"
                name="demo_url"
                type="url"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Tech Tags (comma-separated)
            </label>
            <input
              id="proj-tags"
              name="tags"
              placeholder="typescript, hono, cloudflare-workers"
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Cover Image (R2)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <input
                id="proj-cover-file"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="text-xs text-slate-300"
              />
              <button
                type="button"
                id="proj-cover-upload-btn"
                className="px-3 py-1.5 rounded-lg text-xs bg-slate-800 text-white hover:bg-slate-700"
              >
                Upload Cover
              </button>
              <input
                id="proj-cover-url"
                name="cover_image_url"
                placeholder="/cdn/..."
                className="flex-1 min-w-[200px] rounded-xl bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Description (Markdown)
            </label>
            <textarea
              id="proj-desc"
              name="description"
              rows={10}
              required
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm font-mono text-white"
            />
          </div>

          <button
            type="submit"
            className="px-6 py-2.5 rounded-xl text-sm font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400"
          >
            Save Project
          </button>
        </form>

        <script
          dangerouslySetInnerHTML={{
            __html: `
              const ALLOWED_CATEGORIES = [
                'general',
                'cli-tools',
                'web-apps',
                'developer-tools',
                'ai-ml',
                'databases',
                'security',
                'apis-sdks'
              ];

              function getCsrfToken() {
                const names = ['__Host-ghost_csrf', 'ghost_csrf'];
                for (const part of document.cookie.split(';')) {
                  const idx = part.indexOf('=');
                  if (idx === -1) continue;
                  const k = part.slice(0, idx).trim();
                  if (names.includes(k)) return decodeURIComponent(part.slice(idx + 1).trim());
                }
                return '';
              }

              function extractErrMsg(data, fallback) {
                if (typeof data?.error === 'string') return data.error;
                if (data?.error?.message) return data.error.message;
                if (data?.message) return data.message;
                return fallback;
              }

              function getSelectedCategory() {
                const rawCategory = (document.getElementById('proj-category')?.value || '').trim().toLowerCase();
                return ALLOWED_CATEGORIES.includes(rawCategory) ? rawCategory : 'developer-tools';
              }

              async function importGithubByUrl(repoUrl) {
                const trimmed = (repoUrl || '').trim();
                if (!trimmed) {
                  window.ghostToast('Enter a GitHub repository URL', true);
                  return;
                }
                const csrf = getCsrfToken();
                const res = await fetch('/api/v1/projects/import-github', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                    ...(csrf ? { 'x-csrf-token': csrf } : {})
                  },
                  body: JSON.stringify({ repo_url: trimmed })
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                  window.ghostToast(extractErrMsg(data, 'Import failed'), true);
                  return;
                }
                const d = data.draft || {};
                document.getElementById('proj-title').value = (d.title || '').slice(0, 140);
                document.getElementById('proj-tagline').value = (d.tagline || '').slice(0, 140);
                document.getElementById('proj-desc').value = (d.description || '').slice(0, 45000);
                document.getElementById('proj-repo').value = d.repo_url || trimmed;
                document.getElementById('proj-tags').value = (d.tech_tags || []).slice(0, 12).join(', ');
                window.ghostToast('Imported GitHub metadata', false);
                document.getElementById('create-project-form')?.scrollIntoView({ behavior: 'smooth' });
              }

              window.importGithubDraft = async function () {
                const repo_url = document.getElementById('gh-import-url')?.value || '';
                await importGithubByUrl(repo_url);
              };

              document.getElementById('gh-import-url-btn')?.addEventListener('click', () => {
                window.importGithubDraft();
              });

              document.getElementById('gh-connect-form')?.addEventListener('submit', async (e) => {
                e.preventDefault();
                const login = (document.getElementById('gh-connect-login')?.value || '').trim();
                const accessToken = (document.getElementById('gh-connect-token')?.value || '').trim();
                const csrf = getCsrfToken();
                const res = await fetch('/api/v1/github/connect', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                    ...(csrf ? { 'x-csrf-token': csrf } : {})
                  },
                  body: JSON.stringify({ login, accessToken: accessToken || undefined })
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                  window.ghostToast(extractErrMsg(data, 'Could not connect GitHub'), true);
                  return;
                }
                await fetch('/api/v1/github/repos?refresh=1');
                location.reload();
              });

              document.getElementById('gh-disconnect-btn')?.addEventListener('click', async () => {
                const csrf = getCsrfToken();
                const res = await fetch('/api/v1/github/connect', {
                  method: 'DELETE',
                  headers: {
                    'X-Requested-With': 'XMLHttpRequest',
                    ...(csrf ? { 'x-csrf-token': csrf } : {})
                  }
                });
                if (res.ok) location.reload();
              });

              document.getElementById('gh-sync-repos-btn')?.addEventListener('click', async () => {
                const res = await fetch('/api/v1/github/repos?refresh=1');
                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                  window.ghostToast(extractErrMsg(data, 'Failed to sync GitHub repos'), true);
                  return;
                }
                location.reload();
              });

              document.getElementById('gh-repo-search')?.addEventListener('input', (e) => {
                const q = (e.target.value || '').trim().toLowerCase();
                let visible = 0;
                document.querySelectorAll('#gh-repos-list > [data-gh-filter]').forEach((card) => {
                  const hay = card.getAttribute('data-gh-filter') || '';
                  const show = !q || hay.includes(q);
                  card.style.display = show ? '' : 'none';
                  if (show) visible += 1;
                });
                const statusEl = document.getElementById('gh-repo-status');
                if (statusEl) statusEl.textContent = visible + ' repo' + (visible === 1 ? '' : 's');
              });

              document.querySelectorAll('.gh-use-repo-btn').forEach((btn) => {
                btn.addEventListener('click', async () => {
                  const repoUrl = btn.getAttribute('data-use-repo-url') || '';
                  const inputEl = document.getElementById('gh-import-url');
                  if (inputEl) inputEl.value = repoUrl;
                  await importGithubByUrl(repoUrl);
                });
              });

              document.querySelectorAll('.gh-publish-repo-btn').forEach((btn) => {
                btn.addEventListener('click', async () => {
                  const name = (btn.getAttribute('data-publish-name') || '').slice(0, 140);
                  const tagline = (btn.getAttribute('data-publish-tagline') || name || 'GitHub repository').slice(0, 140);
                  const repoUrl = btn.getAttribute('data-publish-url') || '';
                  const lang = (btn.getAttribute('data-publish-lang') || '').trim().toLowerCase();
                  const tags = lang ? [lang, 'github'] : ['github'];
                  const csrf = getCsrfToken();

                  const res = await fetch('/api/v1/projects', {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      'X-Requested-With': 'XMLHttpRequest',
                      ...(csrf ? { 'x-csrf-token': csrf } : {})
                    },
                    body: JSON.stringify({
                      title: name,
                      category: getSelectedCategory(),
                      tagline,
                      version: '1.0.0',
                      visibility: 'public',
                      status: 'published',
                      tech_tags: tags,
                      repo_url: repoUrl || null,
                      description: tagline + '\\n\\nRepository: ' + repoUrl
                    })
                  });
                  const data = await res.json().catch(() => ({}));
                  if (!res.ok) {
                    window.ghostToast(extractErrMsg(data, 'Failed to publish repository'), true);
                    return;
                  }
                  location.href = '/projects/' + data.project.slug;
                });
              });

              document.getElementById('proj-cover-upload-btn')?.addEventListener('click', async () => {
                if (typeof window.uploadMediaFile === 'function') {
                  window.uploadMediaFile('proj-cover-file', 'cover', (url) => {
                    document.getElementById('proj-cover-url').value = url;
                  });
                }
              });

              document.getElementById('create-project-form').addEventListener('submit', async (e) => {
                e.preventDefault();
                const rawTitle = document.getElementById('proj-title').value.trim();
                const title = rawTitle.slice(0, 140);
                const category = getSelectedCategory();
                const rawTagline = document.getElementById('proj-tagline').value.trim();
                const tagline = (rawTagline || title || 'Imported open-source project').slice(0, 140);
                const version = document.getElementById('proj-version').value.trim() || '1.0.0';
                const visibility = document.getElementById('proj-visibility').value;
                const status = document.getElementById('proj-status').value;
                const tags = document.getElementById('proj-tags').value
                  .split(',')
                  .map(s => s.trim().toLowerCase())
                  .filter(Boolean)
                  .slice(0, 12);
                const cover = document.getElementById('proj-cover-url').value.trim();
                const repo = document.getElementById('proj-repo').value.trim();
                const demo = document.getElementById('proj-demo').value.trim();
                const rawDesc = document.getElementById('proj-desc').value.trim();
                const description = (rawDesc || tagline).slice(0, 45000);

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
                    category,
                    tagline,
                    version,
                    visibility,
                    status,
                    tech_tags: tags,
                    cover_image_url: cover || null,
                    repo_url: repo || null,
                    demo_url: demo || null,
                    description
                  })
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                  const fieldErrors = data?.error?.details?.fieldErrors;
                  const detailsText = fieldErrors
                    ? ' — ' + Object.entries(fieldErrors).map(([k, v]) => k + ': ' + (Array.isArray(v) ? v.join(', ') : v)).join('; ')
                    : '';
                  return window.ghostToast(extractErrMsg(data, 'Failed to save project') + detailsText, true);
                }
                location.href = '/projects/' + data.project.slug;
              });
            `
          }}
        />
      </div>
    </Layout>
  );
});
