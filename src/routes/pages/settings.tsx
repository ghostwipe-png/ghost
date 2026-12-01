import { Hono } from "hono";
import type { Env } from "../../env.d";
import { listApiKeysForUser } from "../../db/queries/api-keys";
import { getUnreadNotificationCount } from "../../db/queries/notifications";
import { requireAuth, type AuthContext } from "../../middleware/auth";
import { Layout } from "../../ui/components/Layout";

export const settingsPageRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

settingsPageRoutes.get("/settings", requireAuth, async (c) => {
  return c.redirect("/settings/keys");
});

settingsPageRoutes.get("/settings/keys", requireAuth, async (c) => {
  const user = c.get("auth")!.user;
  const unread = await getUnreadNotificationCount(c.env.DB, user.id);
  const keys = await listApiKeysForUser(c.env.DB, user.id);

  return c.html(
    <Layout title="API Keys — Ghost Settings" user={user} unreadNotifications={unread}>
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-white">API Keys</h1>
          <p className="text-sm text-slate-400">
            Generate personal access tokens for CLI, CI/CD, and scoped API requests.
          </p>
        </div>

        <form
          id="create-key-form"
          className="rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Key Name</label>
              <input
                id="key-name"
                name="name"
                required
                placeholder="ci-deploy"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Scopes</label>
              <div className="flex flex-wrap gap-3 pt-1.5 text-xs text-slate-200">
                <label className="inline-flex items-center gap-1.5">
                  <input type="checkbox" name="scopes" value="projects:read" defaultChecked />
                  <span>projects:read</span>
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input type="checkbox" name="scopes" value="projects:write" defaultChecked />
                  <span>projects:write</span>
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input type="checkbox" name="scopes" value="profile:read" defaultChecked />
                  <span>profile:read</span>
                </label>
              </div>
            </div>
          </div>

          <button
            type="submit"
            className="px-5 py-2 rounded-xl text-sm font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400"
          >
            Generate API Key
          </button>
        </form>

        <div
          id="new-key-banner"
          className="hidden rounded-2xl bg-emerald-950/60 border border-emerald-700/70 p-4 space-y-2"
        >
          <div className="text-xs font-semibold text-emerald-300">
            Copy this key now — it will not be shown again:
          </div>
          <div className="flex items-center gap-2">
            <code
              id="new-key-value"
              className="flex-1 rounded-lg bg-slate-950 px-3 py-2 text-xs font-mono text-emerald-200 break-all"
            />
            <button
              type="button"
              onclick="window.copyGeneratedKey()"
              className="px-3 py-2 rounded-lg text-xs font-medium bg-emerald-500 text-slate-950 hover:bg-emerald-400"
            >
              Copy
            </button>
          </div>
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-3">
          <h2 className="text-sm font-semibold text-white">Active & Recent Keys</h2>
          <div id="keys-list" className="space-y-2">
            {keys.length === 0 ? (
              <p className="text-xs text-slate-400">No API keys created yet.</p>
            ) : (
              keys.map((k) => (
                <div
                  key={k.id}
                  data-key-id={k.id}
                  className="flex items-center justify-between gap-4 rounded-xl bg-slate-950 border border-slate-800 px-4 py-3"
                >
                  <div>
                    <div className="text-sm font-medium text-white">{k.name}</div>
                    <div className="text-xs text-slate-400">
                      {k.revoked_at ? "Revoked" : `Created ${k.created_at}`}
                    </div>
                  </div>
                  {!k.revoked_at && (
                    <button
                      type="button"
                      onclick={`window.revokeApiKey('${k.id}')`}
                      className="px-3 py-1.5 rounded-lg text-xs bg-rose-950 text-rose-200 border border-rose-800 hover:bg-rose-900"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        <script
          dangerouslySetInnerHTML={{
            __html: `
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

              window.copyGeneratedKey = async function () {
                const val = document.getElementById('new-key-value')?.textContent || '';
                if (!val) return;
                await navigator.clipboard?.writeText(val).catch(() => {});
                window.ghostToast?.('Copied API key', false);
              };

              window.revokeApiKey = async function (id) {
                const csrf = getCsrfToken();
                const res = await fetch('/api/v1/keys/' + encodeURIComponent(id), {
                  method: 'DELETE',
                  headers: {
                    'X-Requested-With': 'XMLHttpRequest',
                    ...(csrf ? { 'x-csrf-token': csrf } : {})
                  }
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) return window.ghostToast?.(extractErrMsg(data, 'Failed to revoke key'), true);
                window.ghostToast?.('API key revoked', false);
                location.reload();
              };

              document.getElementById('create-key-form').addEventListener('submit', async (e) => {
                e.preventDefault();
                const name = document.getElementById('key-name').value.trim();
                const scopes = Array.from(
                  document.querySelectorAll('#create-key-form input[name="scopes"]:checked')
                ).map((el) => el.value);

                const csrf = getCsrfToken();
                const res = await fetch('/api/v1/keys', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                    ...(csrf ? { 'x-csrf-token': csrf } : {})
                  },
                  body: JSON.stringify({ name, scopes })
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                  return window.ghostToast?.(extractErrMsg(data, 'Failed to generate API key'), true);
                }

                const secret = data.api_key || data.key || '';
                if (secret) {
                  document.getElementById('new-key-value').textContent = secret;
                  document.getElementById('new-key-banner').classList.remove('hidden');
                }
                document.getElementById('key-name').value = '';
                window.ghostToast?.('API key generated', false);
              });
            `
          }}
        />
      </div>
    </Layout>
  );
});
