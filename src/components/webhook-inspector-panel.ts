export function renderWebhookInspectorPanel(props: { csrfToken?: string } = {}): string {
  const esc = (v: string) =>
    v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  return `
<section id="ghost-webhook-inspector"
  data-csrf="${esc(props.csrfToken ?? "")}"
  class="rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-5 text-slate-100">
  <div class="flex flex-wrap items-center justify-between gap-3">
    <div>
      <h2 class="text-lg font-bold text-white">Webhook Inspector &amp; Secret Rotation</h2>
      <p class="text-xs text-slate-400 mt-0.5">
        Send test deliveries, bulk-replay failed events, inspect delivery history, and rotate signing secrets.
      </p>
    </div>
    <button type="button" id="wh-reload-btn"
      class="px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-800 text-slate-200 hover:bg-slate-700">
      Refresh Webhooks
    </button>
  </div>

  <!-- One-time Secret Reveal Banner -->
  <div id="wh-secret-banner"
    class="hidden rounded-xl bg-emerald-950/70 border border-emerald-500/40 p-4 space-y-2">
    <div class="flex items-center justify-between gap-2">
      <span class="text-xs font-semibold text-emerald-300">
        New Signing Secret (shown once — copy now)
      </span>
      <div class="flex items-center gap-2">
        <button type="button" id="wh-copy-secret-btn"
          class="px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400">
          Copy
        </button>
        <button type="button" id="wh-dismiss-secret-btn"
          class="px-2.5 py-1 rounded-lg text-xs bg-slate-800 text-slate-300 hover:bg-slate-700">
          Dismiss
        </button>
      </div>
    </div>
    <code id="wh-secret-value" class="block font-mono text-xs text-white break-all select-all"></code>
  </div>

  <!-- Webhooks List -->
  <div id="wh-list" class="space-y-3 text-xs">
    <div class="rounded-xl bg-slate-950 p-4 text-slate-400">Loading webhooks…</div>
  </div>

  <!-- Delivery Inspector Drawer -->
  <div id="wh-deliveries-panel"
    class="hidden rounded-xl bg-slate-950 border border-slate-800 p-4 space-y-3">
    <div class="flex items-center justify-between gap-2">
      <div>
        <div id="wh-deliveries-title" class="text-sm font-semibold text-white">Deliveries</div>
        <div id="wh-deliveries-sub" class="text-xs text-slate-400">Recent attempt log</div>
      </div>
      <button type="button" id="wh-close-deliveries-btn"
        class="px-2.5 py-1 rounded-lg text-xs bg-slate-800 text-slate-300 hover:bg-slate-700">
        Close
      </button>
    </div>
    <div id="wh-deliveries-list" class="space-y-2 max-h-72 overflow-y-auto text-xs"></div>
  </div>
</section>

<script>
(() => {
  const root = document.getElementById("ghost-webhook-inspector");
  if (!root) return;
  const csrf = root.dataset.csrf || "";
  const listEl = document.getElementById("wh-list");
  const delivPanel = document.getElementById("wh-deliveries-panel");
  const delivTitle = document.getElementById("wh-deliveries-title");
  const delivSub = document.getElementById("wh-deliveries-sub");
  const delivList = document.getElementById("wh-deliveries-list");
  const secretBanner = document.getElementById("wh-secret-banner");
  const secretVal = document.getElementById("wh-secret-value");

  const esc = (s) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const headers = (json = false) => ({
    ...(json ? { "Content-Type": "application/json" } : {}),
    "X-Requested-With": "XMLHttpRequest",
    ...(csrf ? { "x-csrf-token": csrf } : {})
  });

  const notify = (msg, isErr = false) => {
    if (typeof window.ghostToast === "function") {
      window.ghostToast(msg, isErr);
    }
  };

  async function loadWebhooks() {
    if (!listEl) return;
    try {
      const res = await fetch("/api/v1/webhooks");
      if (!res.ok) {
        listEl.innerHTML = '<div class="rounded-xl bg-slate-950 p-4 text-slate-400">Unable to load webhooks (sign in or check scopes).</div>';
        return;
      }
      const data = await res.json();
      const hooks = Array.isArray(data.webhooks) ? data.webhooks : Array.isArray(data) ? data : [];
      if (!hooks.length) {
        listEl.innerHTML = '<div class="rounded-xl bg-slate-950 p-4 text-slate-400">No webhooks configured yet.</div>';
        return;
      }
      listEl.innerHTML = hooks
        .map((h) => {
          const id = esc(h.id);
          const url = esc(h.url);
          const active = h.active !== 0 && h.active !== false;
          const events = Array.isArray(h.events)
            ? h.events.join(", ")
            : esc(h.events_json || "all");
          return (
            '<div class="rounded-xl bg-slate-950 border border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">' +
            '<div class="min-w-0 space-y-1">' +
            '<div class="flex items-center gap-2">' +
            '<span class="font-mono text-white truncate">' + url + '</span>' +
            '<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold ' +
            (active ? "bg-emerald-500/10 text-emerald-400" : "bg-slate-800 text-slate-400") + '">' +
            (active ? "Active" : "Inactive") + '</span>' +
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
        .join("");
    } catch {
      listEl.innerHTML = '<div class="rounded-xl bg-slate-950 p-4 text-rose-300">Network error loading webhooks.</div>';
    }
  }

  async function inspectDeliveries(webhookId) {
    if (!delivPanel || !delivList) return;
    delivPanel.classList.remove("hidden");
    delivTitle.textContent = "Deliveries — " + webhookId;
    delivList.innerHTML = '<div class="text-slate-400">Loading delivery attempts…</div>';
    const res = await fetch("/api/v1/webhooks/" + encodeURIComponent(webhookId) + "/deliveries");
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      delivList.innerHTML = '<div class="text-rose-300">' + esc(data?.error?.message || data?.message || "Failed to load deliveries") + '</div>';
      return;
    }
    const items = Array.isArray(data.deliveries) ? data.deliveries : Array.isArray(data) ? data : [];
    delivSub.textContent = items.length + " recent attempt" + (items.length === 1 ? "" : "s");
    delivList.innerHTML = items.length
      ? items
          .map((d) => {
            const ok = Number(d.status_code) >= 200 && Number(d.status_code) < 300;
            return (
              '<div class="rounded-lg bg-slate-900 p-3 flex items-center justify-between gap-3">' +
              '<div class="min-w-0">' +
              '<div class="font-mono text-white">' + esc(d.event_type || d.event || "event") + '</div>' +
              '<div class="text-slate-400 truncate">' + esc(d.created_at || "") + (d.error_message ? " • " + esc(d.error_message) : "") + '</div>' +
              '</div>' +
              '<span class="px-2 py-0.5 rounded font-mono text-[11px] ' +
              (ok ? "bg-emerald-500/10 text-emerald-400" : "bg-rose-500/10 text-rose-300") + '">' +
              esc(d.status_code ?? d.status ?? "ERR") + '</span>' +
              '</div>'
            );
          })
          .join("")
      : '<div class="text-slate-400">No deliveries recorded for this webhook.</div>';
  }

  listEl?.addEventListener("click", async (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;

    const pingId = btn.getAttribute("data-wh-ping");
    if (pingId) {
      const res = await fetch("/api/v1/webhooks/" + encodeURIComponent(pingId) + "/test", {
        method: "POST",
        headers: headers(true),
        body: JSON.stringify({})
      });
      const data = await res.json().catch(() => ({}));
      notify(res.ok ? "Test ping dispatched" : (data?.error?.message || data?.message || "Ping failed"), !res.ok);
      if (delivPanel && !delivPanel.classList.contains("hidden")) inspectDeliveries(pingId);
      return;
    }

    const inspectId = btn.getAttribute("data-wh-inspect");
    if (inspectId) {
      await inspectDeliveries(inspectId);
      return;
    }

    const replayId = btn.getAttribute("data-wh-replay");
    if (replayId) {
      const res = await fetch("/api/v1/webhooks/" + encodeURIComponent(replayId) + "/deliveries/replay-failed", {
        method: "POST",
        headers: headers(true),
        body: JSON.stringify({})
      });
      const data = await res.json().catch(() => ({}));
      notify(
        res.ok ? "Replayed failed deliveries (" + (data.replayed ?? data.count ?? "ok") + ")" : (data?.error?.message || data?.message || "Replay failed"),
        !res.ok
      );
      if (delivPanel && !delivPanel.classList.contains("hidden")) inspectDeliveries(replayId);
      return;
    }

    const rotateId = btn.getAttribute("data-wh-rotate");
    if (rotateId) {
      if (!window.confirm("Rotate signing secret for webhook " + rotateId + "? Update your consumer verification secret.")) return;
      const res = await fetch("/api/v1/webhooks/" + encodeURIComponent(rotateId) + "/rotate-secret", {
        method: "POST",
        headers: headers(true),
        body: JSON.stringify({})
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify(data?.error?.message || data?.message || "Secret rotation failed", true);
        return;
      }
      if (secretBanner && secretVal && data.secret) {
        secretVal.textContent = data.secret;
        secretBanner.classList.remove("hidden");
      }
      notify("Signing secret rotated", false);
    }
  });

  document.getElementById("wh-copy-secret-btn")?.addEventListener("click", async () => {
    const text = secretVal?.textContent || "";
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      notify("Secret copied to clipboard", false);
    } catch {
      notify("Copy manually from banner", false);
    }
  });

  document.getElementById("wh-dismiss-secret-btn")?.addEventListener("click", () => {
    if (secretVal) secretVal.textContent = "";
    secretBanner?.classList.add("hidden");
  });

  document.getElementById("wh-close-deliveries-btn")?.addEventListener("click", () => {
    delivPanel?.classList.add("hidden");
  });

  document.getElementById("wh-reload-btn")?.addEventListener("click", loadWebhooks);
  loadWebhooks();
})();
</script>`;
}
