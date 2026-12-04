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

function renderWebhookInspectorMarkup(): string {
  return `
    <section id="ghost-webhook-inspector" class="rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-5">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="text-lg font-bold text-white">Webhooks, Deliveries &amp; Secret Rotation</h2>
          <p class="text-xs text-slate-400 mt-0.5">
            Inspect delivery attempts, send test pings, bulk-replay failed deliveries, and rotate signing secrets.
          </p>
        </div>
        <button
          type="button"
          id="wh-reload-btn"
          class="px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-800 text-slate-200 hover:bg-slate-700"
        >
          Refresh Webhooks
        </button>
      </div>

      <div id="wh-secret-banner" class="hidden rounded-xl bg-emerald-950/70 border border-emerald-500/40 p-4 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-semibold text-emerald-300">
            New Signing Secret (shown once — copy now)
          </span>
          <div class="flex items-center gap-2">
            <button
              type="button"
              id="wh-copy-secret-btn"
              class="px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400"
            >
              Copy
            </button>
            <button
              type="button"
              id="wh-dismiss-secret-btn"
              class="px-2.5 py-1 rounded-lg text-xs bg-slate-800 text-slate-300 hover:bg-slate-700"
            >
              Dismiss
            </button>
          </div>
        </div>
        <code id="wh-secret-value" class="block font-mono text-xs text-white break-all select-all"></code>
      </div>

      <div id="wh-list" class="space-y-3 text-xs">
        <div class="rounded-xl bg-slate-950 border border-slate-800 p-4 text-slate-400">
          Loading webhooks…
        </div>
      </div>

      <div id="wh-deliveries-panel" class="hidden rounded-xl bg-slate-950 border border-slate-800 p-4 space-y-3">
        <div class="flex items-center justify-between gap-2">
          <div>
            <div id="wh-deliveries-title" class="text-sm font-semibold text-white">Deliveries</div>
            <div id="wh-deliveries-sub" class="text-xs text-slate-400">Recent delivery log</div>
          </div>
          <button
            type="button"
            id="wh-close-deliveries-btn"
            class="px-2.5 py-1 rounded-lg text-xs bg-slate-800 text-slate-300 hover:bg-slate-700"
          >
            Close
          </button>
        </div>
        <div id="wh-deliveries-list" class="space-y-2 max-h-72 overflow-y-auto text-xs"></div>
      </div>
    </section>

    <script>
      (function () {
        const root = document.getElementById('ghost-webhook-inspector');
        if (!root) return;

        const listEl = document.getElementById('wh-list');
        const delivPanel = document.getElementById('wh-deliveries-panel');
        const delivTitle = document.getElementById('wh-deliveries-title');
        const delivSub = document.getElementById('wh-deliveries-sub');
        const delivList = document.getElementById('wh-deliveries-list');
        const secretBanner = document.getElementById('wh-secret-banner');
        const secretVal = document.getElementById('wh-secret-value');

        function whCsrf() {
          if (typeof getCsrfToken === 'function') return getCsrfToken();
          return '';
        }

        function whHeaders(json) {
          const csrf = whCsrf();
          return {
            ...(json ? { 'Content-Type': 'application/json' } : {}),
            'X-Requested-With': 'XMLHttpRequest',
            ...(csrf ? { 'x-csrf-token': csrf } : {})
          };
        }

        function whNotify(msg, isErr) {
          if (typeof window.ghostToast === 'function') {
            window.ghostToast(msg, Boolean(isErr));
          }
        }

        function esc(str) {
          return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
        }

        async function loadWebhooks() {
          if (!listEl) return;
          try {
            const res = await fetch('/api/v1/webhooks');
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
              listEl.innerHTML = '<div class="rounded-xl bg-slate-950 border border-slate-800 p-4 text-slate-400">' +
                esc((typeof data?.error === 'string' ? data.error : data?.error?.message) || 'Could not load webhooks') +
                '</div>';
              return;
            }
            const hooks = Array.isArray(data.webhooks) ? data.webhooks : Array.isArray(data) ? data : [];
            if (!hooks.length) {
              listEl.innerHTML = '<div class="rounded-xl bg-slate-950 border border-slate-800 p-4 text-slate-400">No webhooks configured yet.</div>';
              return;
            }
            listEl.innerHTML = hooks
              .map((h) => {
                const id = esc(h.id);
                const url = esc(h.url);
                const active = h.active !== 0 && h.active !== false;
                const events = Array.isArray(h.events) ? h.events.join(', ') : esc(h.events_json || 'all');
                return (
                  '<div class="rounded-xl bg-slate-950 border border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">' +
                  '<div class="min-w-0 space-y-1">' +
                  '<div class="flex items-center gap-2">' +
                  '<span class="font-mono text-white truncate">' + url + '</span>' +
                  '<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold ' +
                  (active ? 'bg-emerald-500/10 text-emerald-400' : 'bg-slate-800 text-slate-400') + '">' +
                  (active ? 'Active' : 'Inactive') + '</span>' +
                  '</div>' +
                  '<div class="text-slate-400 font-mono truncate">ID: ' + id + ' • Events: ' + esc(events) + '</div>' +
                  '</div>' +
                  '<div class="flex items-center gap-2 flex-wrap">' +
                  '<button type="button" data-wh-ping="' + id + '" class="px-2.5 py-1.5 rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700 font-medium">Test Ping</button>' +
                  '<button type="button" data-wh-inspect="' + id + '" class="px-2.5 py-1.5 rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700 font-medium">Deliveries</button>' +
                  '<button type="button" data-wh-replay="' + id + '" class="px-2.5 py-1.5 rounded-lg bg-amber-500/10 text-amber-300 border border-amber-500/25 hover:bg-amber-500/20 font-medium">Replay Failed</button>' +
                  '<button type="button" data-wh-rotate="' + id + '" class="px-2.5 py-1.5 rounded-lg bg-emerald-500/10 text-emerald-300 border border-emerald-500/25 hover:bg-emerald-500/20 font-medium">Rotate Secret</button>' +
                  '</div>' +
                  '</div>'
                );
              })
              .join('');
          } catch {
            listEl.innerHTML = '<div class="rounded-xl bg-slate-950 border border-slate-800 p-4 text-rose-300">Network error loading webhooks.</div>';
          }
        }

        async function inspectDeliveries(webhookId) {
          if (!delivPanel || !delivList) return;
          delivPanel.classList.remove('hidden');
          if (delivTitle) delivTitle.textContent = 'Deliveries — ' + webhookId;
          delivList.innerHTML = '<div class="text-slate-400">Loading delivery attempts…</div>';
          const res = await fetch('/api/v1/webhooks/' + encodeURIComponent(webhookId) + '/deliveries');
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            delivList.innerHTML = '<div class="text-rose-300">' + esc((typeof data?.error === 'string' ? data.error : data?.error?.message) || 'Failed to load deliveries') + '</div>';
            return;
          }
          const items = Array.isArray(data.deliveries) ? data.deliveries : Array.isArray(data) ? data : [];
          if (delivSub) delivSub.textContent = items.length + ' recent attempt' + (items.length === 1 ? '' : 's');
          delivList.innerHTML = items.length
            ? items
                .map((d) => {
                  const code = Number(d.status_code);
                  const ok = code >= 200 && code < 300;
                  return (
                    '<div class="rounded-lg bg-slate-900 border border-slate-800 p-3 flex items-center justify-between gap-3">' +
                    '<div class="min-w-0">' +
                    '<div class="font-mono text-white">' + esc(d.event_type || d.event || 'event') + '</div>' +
                    '<div class="text-slate-400 truncate">' + esc(d.created_at || '') + (d.error_message ? ' • ' + esc(d.error_message) : '') + '</div>' +
                    '</div>' +
                    '<span class="px-2 py-0.5 rounded font-mono text-[11px] shrink-0 ' +
                    (ok ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-300') + '">' +
                    esc(d.status_code ?? d.status ?? 'ERR') + '</span>' +
                    '</div>'
                  );
                })
                .join('')
            : '<div class="text-slate-400">No deliveries recorded for this webhook.</div>';
        }

        listEl?.addEventListener('click', async (e) => {
          const btn = e.target.closest('button');
          if (!btn) return;

          const pingId = btn.getAttribute('data-wh-ping');
          if (pingId) {
            const res = await fetch('/api/v1/webhooks/' + encodeURIComponent(pingId) + '/test', {
              method: 'POST',
              headers: whHeaders(true),
              body: JSON.stringify({})
            });
            const data = await res.json().catch(() => ({}));
            whNotify(res.ok ? 'Test ping dispatched' : ((typeof data?.error === 'string' ? data.error : data?.error?.message) || 'Test ping failed'), !res.ok);
            if (delivPanel && !delivPanel.classList.contains('hidden')) inspectDeliveries(pingId);
            return;
          }

          const inspectId = btn.getAttribute('data-wh-inspect');
          if (inspectId) {
            await inspectDeliveries(inspectId);
            return;
          }

          const replayId = btn.getAttribute('data-wh-replay');
          if (replayId) {
            const res = await fetch('/api/v1/webhooks/' + encodeURIComponent(replayId) + '/deliveries/replay-failed', {
              method: 'POST',
              headers: whHeaders(true),
              body: JSON.stringify({})
            });
            const data = await res.json().catch(() => ({}));
            whNotify(
              res.ok
                ? 'Replayed failed deliveries (' + (data.replayed ?? data.count ?? 'done') + ')'
                : ((typeof data?.error === 'string' ? data.error : data?.error?.message) || 'Replay failed'),
              !res.ok
            );
            if (delivPanel && !delivPanel.classList.contains('hidden')) inspectDeliveries(replayId);
            return;
          }

          const rotateId = btn.getAttribute('data-wh-rotate');
          if (rotateId) {
            if (!window.confirm('Rotate signing secret for webhook ' + rotateId + '?')) return;
            const res = await fetch('/api/v1/webhooks/' + encodeURIComponent(rotateId) + '/rotate-secret', {
              method: 'POST',
              headers: whHeaders(true),
              body: JSON.stringify({})
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
              whNotify((typeof data?.error === 'string' ? data.error : data?.error?.message) || 'Secret rotation failed', true);
              return;
            }
            if (secretBanner && secretVal && data.secret) {
              secretVal.textContent = data.secret;
              secretBanner.classList.remove('hidden');
            }
            whNotify('Signing secret rotated', false);
          }
        });

        document.getElementById('wh-copy-secret-btn')?.addEventListener('click', async () => {
          const text = secretVal?.textContent || '';
          if (!text) return;
          await navigator.clipboard?.writeText(text).catch(() => {});
          whNotify('Copied signing secret', false);
        });

        document.getElementById('wh-dismiss-secret-btn')?.addEventListener('click', () => {
          if (secretVal) secretVal.textContent = '';
          secretBanner?.classList.add('hidden');
        });

        document.getElementById('wh-close-deliveries-btn')?.addEventListener('click', () => {
          delivPanel?.classList.add('hidden');
        });

        document.getElementById('wh-reload-btn')?.addEventListener('click', loadWebhooks);
        loadWebhooks();
      })();
    </script>
  `;
}

settingsPageRoutes.get("/settings/keys", requireAuth, async (c) => {
  const user = c.get("auth")!.user;
  const unread = await getUnreadNotificationCount(c.env.DB, user.id);
  const keys = await listApiKeysForUser(c.env.DB, user.id);

  return c.html(
    <Layout title="API Keys & Webhooks — Ghost Settings" user={user} unreadNotifications={unread}>
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-white">API Keys &amp; Webhooks</h1>
          <p className="text-sm text-slate-400">
            Generate personal access tokens for CLI, CI/CD, and manage webhook deliveries and
            signing secrets.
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
          <h2 className="text-sm font-semibold text-white">Active &amp; Recent Keys</h2>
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

        <div dangerouslySetInnerHTML={{ __html: renderWebhookInspectorMarkup() }} />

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
