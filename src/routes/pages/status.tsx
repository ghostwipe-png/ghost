import { Hono } from "hono";
import type { Env } from "../../env.d";
import { getUnreadNotificationCount } from "../../db/queries/notifications";
import type { AuthContext } from "../../middleware/auth";
import { Layout } from "../../ui/components/Layout";

export const statusPageRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

statusPageRoutes.get("/status", async (c) => {
  const user = c.get("auth")?.user;
  const unread = user ? await getUnreadNotificationCount(c.env.DB, user.id) : 0;

  let d1Ok = false;
  try {
    await c.env.DB.prepare("SELECT 1 AS ok").first();
    d1Ok = true;
  } catch {
    d1Ok = false;
  }

  let kvOk = false;
  try {
    await c.env.KV.put("ghost:healthcheck", "ok", { expirationTtl: 60 });
    const val = await c.env.KV.get("ghost:healthcheck");
    kvOk = val === "ok";
  } catch {
    kvOk = false;
  }

  const r2Ok = Boolean(c.env.MEDIA_BUCKET);
  const initialAllOk = d1Ok && kvOk && r2Ok;

  const checks = [
    { name: "Cloudflare Worker Runtime", ok: true, detail: "Hono SSR + Edge Isolate active" },
    {
      name: "D1 SQLite Database",
      ok: d1Ok,
      detail: d1Ok ? "Query ping succeeded" : "Database ping failed"
    },
    {
      name: "KV Cache & Rate Limiter",
      ok: kvOk,
      detail: kvOk ? "Read/write roundtrip succeeded" : "KV check failed"
    },
    {
      name: "R2 Media Storage",
      ok: r2Ok,
      detail: r2Ok ? "MEDIA_BUCKET bound" : "MEDIA_BUCKET binding missing"
    }
  ];

  return c.html(
    <Layout title="System Status — Ghost" user={user} unreadNotifications={unread}>
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white">System Status</h1>
            <p className="text-sm text-slate-400">
              Live health of Ghost edge bindings, rate-limit quotas, diagnostics, and trending
              projects.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <span id="status-last-updated" className="text-xs font-mono text-slate-400">
              SSR snapshot
            </span>
            <button
              type="button"
              id="status-refresh-btn"
              className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-800 text-slate-100 hover:bg-slate-700"
            >
              Refresh Now
            </button>
            <span
              id="status-overall-badge"
              className={`px-3 py-1 rounded-full text-xs font-semibold ${
                initialAllOk
                  ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                  : "bg-amber-500/15 text-amber-300 border border-amber-500/30"
              }`}
            >
              {initialAllOk ? "All Systems Operational" : "Degraded"}
            </span>
          </div>
        </div>

        <div className="space-y-3">
          {checks.map((item) => (
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 flex items-center justify-between">
              <div>
                <div className="font-medium text-white text-sm">{item.name}</div>
                <div className="text-xs text-slate-400">{item.detail}</div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-lg text-xs font-medium ${
                  item.ok ? "bg-emerald-500/10 text-emerald-400" : "bg-rose-500/10 text-rose-400"
                }`}
              >
                {item.ok ? "Operational" : "Issue"}
              </span>
            </div>
          ))}
        </div>

        {/* Live Sliding-Window Quota Card */}
        <section className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-white">Client Rate-Limit Quota</h2>
              <p id="quota-subject-label" className="text-xs text-slate-400 mt-0.5">
                Inspecting active window…
              </p>
            </div>
            <div className="text-right">
              <div id="quota-fraction" className="text-base font-mono font-bold text-emerald-400">
                — / —
              </div>
              <div id="quota-reset-timer" className="text-xs font-mono text-slate-400">
                Resets in —s
              </div>
            </div>
          </div>

          <div className="w-full h-2 rounded-full bg-slate-950 overflow-hidden">
            <div
              id="quota-progress-bar"
              style="width: 0%; transition: width 240ms cubic-bezier(0.2, 0.8, 0.2, 1);"
              className="h-full rounded-full bg-emerald-400"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="rounded-xl bg-slate-950 p-3">
              <div className="text-slate-400">Limit / Min</div>
              <div id="quota-limit-val" className="font-mono font-semibold text-white mt-1">
                —
              </div>
            </div>
            <div className="rounded-xl bg-slate-950 p-3">
              <div className="text-slate-400">Used</div>
              <div id="quota-used-val" className="font-mono font-semibold text-white mt-1">
                —
              </div>
            </div>
            <div className="rounded-xl bg-slate-950 p-3">
              <div className="text-slate-400">Remaining</div>
              <div id="quota-rem-val" className="font-mono font-semibold text-emerald-400 mt-1">
                —
              </div>
            </div>
            <div className="rounded-xl bg-slate-950 p-3">
              <div className="text-slate-400">Window Bucket</div>
              <div
                id="quota-bucket-val"
                className="font-mono font-semibold text-slate-200 mt-1 truncate"
              >
                —
              </div>
            </div>
          </div>
        </section>

        {/* Extended Diagnostics & Trending Projects */}
        <section className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
          <h2 className="text-base font-semibold text-white">Extended Diagnostics</h2>
          <div
            id="diag-grid"
            className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 text-xs"
          >
            <div className="rounded-xl bg-slate-950 p-3.5 text-slate-400">Loading diagnostics…</div>
          </div>
        </section>

        <section className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">Trending Projects</h2>
            <a
              href="/projects"
              className="text-xs font-medium text-emerald-400 hover:text-emerald-300"
            >
              Browse all →
            </a>
          </div>
          <div id="trending-list" className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-slate-950 p-3.5 text-slate-400">
              Loading trending projects…
            </div>
          </div>
        </section>

        <script
          dangerouslySetInnerHTML={{
            __html: `
              let resetDeadlineMs = 0;

              function escHtml(str) {
                return String(str ?? '')
                  .replace(/&/g, '&amp;')
                  .replace(/</g, '&lt;')
                  .replace(/>/g, '&gt;')
                  .replace(/"/g, '&quot;');
              }

              function updateCountdown() {
                const el = document.getElementById('quota-reset-timer');
                if (!el || !resetDeadlineMs) return;
                const secs = Math.max(Math.ceil((resetDeadlineMs - Date.now()) / 1000), 0);
                el.textContent = 'Resets in ' + secs + 's';
              }

              async function loadTelemetry() {
                const updatedEl = document.getElementById('status-last-updated');
                try {
                  const [quotaRes, diagRes, trendRes] = await Promise.all([
                    fetch('/api/v1/status/quotas'),
                    fetch('/api/v1/status/diagnostics'),
                    fetch('/api/v1/projects/trending?limit=6')
                  ]);

                  if (quotaRes.ok) {
                    const qData = await quotaRes.json();
                    const q = qData.quota || {};
                    const sub = qData.subject || {};
                    const win = qData.window || {};
                    const limit = Number(q.limit_per_minute || 60);
                    const used = Number(q.used || 0);
                    const remaining = Number(q.remaining ?? Math.max(limit - used, 0));
                    const pct = limit > 0 ? Math.min(Math.round((used / limit) * 100), 100) : 0;

                    document.getElementById('quota-subject-label').textContent =
                      sub.type === 'authenticated_user'
                        ? 'Authenticated user @' + (sub.username || sub.id)
                        : 'Anonymous edge client (' + (sub.ip || 'edge') + ')';
                    document.getElementById('quota-fraction').textContent = remaining + ' / ' + limit + ' left';
                    document.getElementById('quota-limit-val').textContent = String(limit);
                    document.getElementById('quota-used-val').textContent = String(used);
                    document.getElementById('quota-rem-val').textContent = String(remaining);
                    document.getElementById('quota-bucket-val').textContent = win.bucket || '—';

                    const bar = document.getElementById('quota-progress-bar');
                    if (bar) {
                      bar.style.width = pct + '%';
                      bar.className = 'h-full rounded-full ' + (pct > 85 ? 'bg-rose-400' : pct > 60 ? 'bg-amber-400' : 'bg-emerald-400');
                    }
                    if (win.reset_at) {
                      resetDeadlineMs = Date.parse(win.reset_at);
                      updateCountdown();
                    }
                  }

                  if (diagRes.ok) {
                    const dData = await diagRes.json();
                    const entries = Object.entries(dData.checks || dData.services || dData)
                      .filter(([k]) => !['schema', 'ok', 'status', 'timestamp'].includes(k));
                    const grid = document.getElementById('diag-grid');
                    if (grid) {
                      grid.innerHTML = entries.length
                        ? entries.map(([key, val]) => {
                            const healthy = typeof val === 'boolean' ? val : (val && typeof val === 'object' ? val.ok !== false : true);
                            const summary = typeof val === 'object' && val !== null
                              ? (val.latency_ms != null ? val.latency_ms + ' ms' : (val.status || JSON.stringify(val)))
                              : String(val);
                            return '<div class="rounded-xl bg-slate-950 p-3.5 flex items-center justify-between gap-2">' +
                              '<div class="min-w-0"><div class="font-mono text-slate-300 truncate">' + escHtml(key) + '</div>' +
                              '<div class="text-slate-400 mt-0.5 truncate">' + escHtml(summary) + '</div></div>' +
                              '<span class="px-2 py-0.5 rounded-md text-[11px] font-semibold shrink-0 ' +
                              (healthy ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-300') + '">' +
                              (healthy ? 'OK' : 'WARN') + '</span></div>';
                          }).join('')
                        : '<div class="rounded-xl bg-slate-950 p-3.5 text-slate-300">Diagnostics endpoint reachable.</div>';
                    }
                  }

                  if (trendRes.ok) {
                    const tData = await trendRes.json();
                    const list = Array.isArray(tData.projects) ? tData.projects : [];
                    const container = document.getElementById('trending-list');
                    if (container) {
                      container.innerHTML = list.length
                        ? list.map((p, idx) =>
                            '<a href="/projects/' + encodeURIComponent(p.slug) + '" class="rounded-xl bg-slate-950 p-3.5 flex items-center justify-between gap-3 hover:bg-slate-800/80 transition">' +
                            '<div class="min-w-0">' +
                            '<div class="font-semibold text-white truncate">#' + (idx + 1) + ' ' + escHtml(p.title) + '</div>' +
                            '<div class="text-slate-400 truncate mt-0.5">' + escHtml(p.tagline || '') + '</div>' +
                            '</div>' +
                            '<div class="font-mono text-emerald-400 shrink-0">v' + escHtml(p.version || '1.0.0') + '</div>' +
                            '</a>'
                          ).join('')
                        : '<div class="rounded-xl bg-slate-950 p-3.5 text-slate-400">No trending projects yet.</div>';
                    }
                  }

                  if (updatedEl) {
                    updatedEl.textContent = 'Updated ' + new Date().toLocaleTimeString();
                  }
                } catch {
                  if (updatedEl) updatedEl.textContent = 'Sync retry pending';
                }
              }

              document.getElementById('status-refresh-btn')?.addEventListener('click', loadTelemetry);
              loadTelemetry();
              setInterval(updateCountdown, 1000);
            `
          }}
        />
      </div>
    </Layout>
  );
});
