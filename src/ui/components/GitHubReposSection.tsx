import type { GitHubRepoSummary } from "../../routes/api/v1/github-repos";

export function GitHubReposSection({
  connectedLogin,
  initialRepos = []
}: {
  connectedLogin: string | null;
  initialRepos?: GitHubRepoSummary[];
}) {
  return (
    <section
      id="github-repos-section"
      className="rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white">GitHub Repositories</h2>
          <p className="text-sm text-slate-400">
            {connectedLogin
              ? `Connected as @${connectedLogin} — browse your repositories and publish directly to Ghost.`
              : "Connect your GitHub account to list your repositories and import them into Ghost."}
          </p>
        </div>

        {connectedLogin ? (
          <div className="flex items-center gap-2">
            <span className="px-3 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              @{connectedLogin}
            </span>
            <button
              type="button"
              id="gh-refresh-btn"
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

      {!connectedLogin ? (
        <form id="gh-connect-form" className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            id="gh-login-input"
            placeholder="GitHub username (e.g. ghostwipe-png)"
            required
            className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-4 py-2.5 text-sm text-white"
          />
          <input
            type="password"
            id="gh-token-input"
            placeholder="Optional personal token for private repos"
            className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-4 py-2.5 text-sm text-white"
          />
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400"
          >
            Connect GitHub
          </button>
        </form>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="search"
              id="gh-repo-filter"
              placeholder="Filter repositories by name, description, or language..."
              className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-4 py-2 text-sm text-white"
            />
            <select
              id="gh-import-category"
              defaultValue="developer-tools"
              className="rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
            >
              <option value="developer-tools">Category: developer-tools</option>
              <option value="web-apps">Category: web-apps</option>
              <option value="cli-tools">Category: cli-tools</option>
              <option value="apis-sdks">Category: apis-sdks</option>
              <option value="databases">Category: databases</option>
              <option value="security">Category: security</option>
              <option value="ai-ml">Category: ai-ml</option>
              <option value="general">Category: general</option>
            </select>
          </div>

          <div id="gh-repos-grid" className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {initialRepos.map((repo) => (
              <div
                data-repo-search={`${repo.name} ${repo.description ?? ""} ${repo.language ?? ""}`.toLowerCase()}
                className="rounded-2xl bg-slate-950 border border-slate-800 p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-400 mb-1">
                    <span className="font-mono text-emerald-400">{repo.full_name}</span>
                    <span>{repo.private ? "Private" : "Public"}</span>
                  </div>
                  <div className="font-semibold text-white text-sm">{repo.name}</div>
                  <p className="text-xs text-slate-400 mt-1 line-clamp-2">
                    {repo.description || "No repository description provided."}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-800/80 text-xs">
                  <div className="text-slate-400 flex items-center gap-3">
                    {repo.language ? <span>{repo.language}</span> : null}
                    <span>★ {repo.stargazers_count}</span>
                    <span>{repo.default_branch}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <a
                      href={repo.html_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 hover:text-white"
                    >
                      GitHub
                    </a>
                    <button
                      type="button"
                      onclick={`window.importGitHubRepo(${JSON.stringify(repo.name)}, ${JSON.stringify(
                        repo.description || repo.name
                      )}, ${JSON.stringify(repo.html_url)}, ${JSON.stringify(repo.language || "")})`}
                      className="px-3 py-1 rounded-lg font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400"
                    >
                      Import
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <script
        dangerouslySetInnerHTML={{
          __html: `
            function ghostGetCsrf() {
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

            document.getElementById('gh-connect-form')?.addEventListener('submit', async (e) => {
              e.preventDefault();
              const login = document.getElementById('gh-login-input').value.trim();
              const accessToken = document.getElementById('gh-token-input').value.trim();
              const csrf = ghostGetCsrf();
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
              if (!res.ok) return window.ghostToast(data?.error?.message || 'Failed to connect GitHub', true);
              location.reload();
            });

            document.getElementById('gh-disconnect-btn')?.addEventListener('click', async () => {
              const csrf = ghostGetCsrf();
              const res = await fetch('/api/v1/github/connect', {
                method: 'DELETE',
                headers: {
                  'X-Requested-With': 'XMLHttpRequest',
                  ...(csrf ? { 'x-csrf-token': csrf } : {})
                }
              });
              if (res.ok) location.reload();
            });

            document.getElementById('gh-refresh-btn')?.addEventListener('click', async () => {
              const res = await fetch('/api/v1/github/repos?refresh=1');
              const data = await res.json().catch(() => ({}));
              if (!res.ok) return window.ghostToast(data?.error?.message || 'Sync failed', true);
              location.reload();
            });

            document.getElementById('gh-repo-filter')?.addEventListener('input', (e) => {
              const q = e.target.value.trim().toLowerCase();
              document.querySelectorAll('#gh-repos-grid > [data-repo-search]').forEach((card) => {
                const hay = card.getAttribute('data-repo-search') || '';
                card.style.display = !q || hay.includes(q) ? '' : 'none';
              });
            });

            window.importGitHubRepo = async function (name, tagline, repoUrl, language) {
              const category = document.getElementById('gh-import-category')?.value || 'developer-tools';
              const csrf = ghostGetCsrf();
              const tags = language ? [language.toLowerCase(), 'github'] : ['github'];
              const res = await fetch('/api/v1/projects', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'X-Requested-With': 'XMLHttpRequest',
                  ...(csrf ? { 'x-csrf-token': csrf } : {})
                },
                body: JSON.stringify({
                  title: String(name).slice(0, 140),
                  tagline: String(tagline).slice(0, 140),
                  description: String(tagline) + '\\n\\nRepository: ' + repoUrl,
                  category,
                  version: '1.0.0',
                  visibility: 'public',
                  status: 'published',
                  repo_url: repoUrl,
                  tech_tags: tags
                })
              });
              const data = await res.json().catch(() => ({}));
              if (!res.ok) return window.ghostToast(data?.error?.message || 'Import failed', true);
              location.href = '/projects/' + data.project.slug;
            };
          `
        }}
      />
    </section>
  );
}
