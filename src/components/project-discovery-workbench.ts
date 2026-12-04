export function renderProjectDiscoveryWorkbench(props: {
  projectId: string;
  projectSlug: string;
  currentVersion: string;
}): string {
  const esc = (v: string) =>
    v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  return `
<section id="ghost-project-discovery"
  data-project-id="${esc(props.projectId)}"
  data-project-slug="${esc(props.projectSlug)}"
  data-current-version="${esc(props.currentVersion)}"
  class="rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-5 text-slate-100">
  <div class="flex flex-wrap items-center justify-between gap-3">
    <div>
      <h2 class="text-lg font-bold text-white">Release Diff, Attestation &amp; AI Metadata</h2>
      <p class="text-xs text-slate-400 mt-0.5">
        Compare versions, inspect provenance attestation, and explore machine-readable manifests.
      </p>
    </div>
    <div class="flex items-center gap-2 flex-wrap text-xs">
      <a href="/api/v1/projects/${encodeURIComponent(props.projectId)}/context.json" target="_blank" rel="noopener noreferrer"
        class="px-2.5 py-1.5 rounded-lg bg-slate-800 text-emerald-300 hover:bg-slate-700 font-mono">
        context.json
      </a>
      <a href="/api/v1/projects/${encodeURIComponent(props.projectId)}/attestation.json" target="_blank" rel="noopener noreferrer"
        class="px-2.5 py-1.5 rounded-lg bg-slate-800 text-emerald-300 hover:bg-slate-700 font-mono">
        attestation.json
      </a>
      <a href="/api/v1/projects/${encodeURIComponent(props.projectId)}/stack.json" target="_blank" rel="noopener noreferrer"
        class="px-2.5 py-1.5 rounded-lg bg-slate-800 text-emerald-300 hover:bg-slate-700 font-mono">
        stack.json
      </a>
    </div>
  </div>

  <!-- Tab Switcher -->
  <div class="flex items-center gap-2 flex-wrap border-b border-slate-800 pb-3 text-xs">
    <button type="button" data-pd-tab="compare"
      class="pd-tab-btn px-3 py-1.5 rounded-lg font-semibold bg-emerald-500 text-slate-950">
      Release Compare
    </button>
    <button type="button" data-pd-tab="attestation"
      class="pd-tab-btn px-3 py-1.5 rounded-lg font-medium bg-slate-800 text-slate-300 hover:bg-slate-700">
      Attestation
    </button>
    <button type="button" data-pd-tab="stack"
      class="pd-tab-btn px-3 py-1.5 rounded-lg font-medium bg-slate-800 text-slate-300 hover:bg-slate-700">
      Stack Graph
    </button>
    <button type="button" data-pd-tab="context"
      class="pd-tab-btn px-3 py-1.5 rounded-lg font-medium bg-slate-800 text-slate-300 hover:bg-slate-700">
      AI Context
    </button>
  </div>

  <!-- Tab 1: Compare -->
  <div data-pd-pane="compare" class="space-y-3 text-xs">
    <div class="flex flex-wrap items-end gap-3">
      <div class="flex-1 min-w-[140px]">
        <label class="block text-slate-400 mb-1">From Version</label>
        <input id="pd-from-ver" type="text" placeholder="e.g. 1.0.0"
          class="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-white font-mono" />
      </div>
      <div class="flex-1 min-w-[140px]">
        <label class="block text-slate-400 mb-1">To Version</label>
        <input id="pd-to-ver" type="text" value="${esc(props.currentVersion)}"
          class="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-white font-mono" />
      </div>
      <button type="button" id="pd-compare-btn"
        class="px-4 py-2 rounded-xl font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400">
        Compare Releases
      </button>
    </div>
    <pre id="pd-compare-out"
      class="rounded-xl bg-slate-950 border border-slate-800 p-4 text-slate-200 font-mono overflow-x-auto max-h-72">Enter a base version (or leave blank to compare latest) and click Compare Releases.</pre>
  </div>

  <!-- Tab 2: Attestation -->
  <div data-pd-pane="attestation" class="hidden space-y-3 text-xs">
    <div class="flex items-center justify-between">
      <span class="text-slate-400">Cryptographic provenance &amp; integrity metadata</span>
      <button type="button" id="pd-load-attestation-btn"
        class="px-3 py-1.5 rounded-lg font-medium bg-slate-800 text-slate-200 hover:bg-slate-700">
        Verify Attestation
      </button>
    </div>
    <pre id="pd-attestation-out"
      class="rounded-xl bg-slate-950 border border-slate-800 p-4 text-emerald-200 font-mono overflow-x-auto max-h-72">Click "Verify Attestation" to fetch /attestation.json.</pre>
  </div>

  <!-- Tab 3: Stack Graph -->
  <div data-pd-pane="stack" class="hidden space-y-3 text-xs">
    <div class="flex items-center justify-between">
      <span class="text-slate-400">Detected frameworks, runtimes &amp; integrations</span>
      <button type="button" id="pd-load-stack-btn"
        class="px-3 py-1.5 rounded-lg font-medium bg-slate-800 text-slate-200 hover:bg-slate-700">
        Load Stack
      </button>
    </div>
    <pre id="pd-stack-out"
      class="rounded-xl bg-slate-950 border border-slate-800 p-4 text-slate-200 font-mono overflow-x-auto max-h-72">Click "Load Stack" to fetch /stack.json.</pre>
  </div>

  <!-- Tab 4: AI Context -->
  <div data-pd-pane="context" class="hidden space-y-3 text-xs">
    <div class="flex items-center justify-between">
      <span class="text-slate-400">Structured context payload for agents &amp; tooling</span>
      <button type="button" id="pd-load-context-btn"
        class="px-3 py-1.5 rounded-lg font-medium bg-slate-800 text-slate-200 hover:bg-slate-700">
        Load Context
      </button>
    </div>
    <pre id="pd-context-out"
      class="rounded-xl bg-slate-950 border border-slate-800 p-4 text-slate-200 font-mono overflow-x-auto max-h-72">Click "Load Context" to fetch /context.json.</pre>
  </div>
</section>

<script>
(() => {
  const root = document.getElementById("ghost-project-discovery");
  if (!root) return;
  const projectId = root.dataset.projectId;

  const tabs = root.querySelectorAll(".pd-tab-btn");
  const panes = root.querySelectorAll("[data-pd-pane]");

  tabs.forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.getAttribute("data-pd-tab");
      tabs.forEach((b) => {
        const active = b === btn;
        b.className = active
          ? "pd-tab-btn px-3 py-1.5 rounded-lg font-semibold bg-emerald-500 text-slate-950"
          : "pd-tab-btn px-3 py-1.5 rounded-lg font-medium bg-slate-800 text-slate-300 hover:bg-slate-700";
      });
      panes.forEach((p) => {
        p.classList.toggle("hidden", p.getAttribute("data-pd-pane") !== target);
      });
    });
  });

  async function fetchJsonInto(url, outEl) {
    if (!outEl) return;
    outEl.textContent = "Loading…";
    try {
      const res = await fetch(url);
      const data = await res.json().catch(() => ({}));
      outEl.textContent = JSON.stringify(data, null, 2);
    } catch {
      outEl.textContent = "Failed to load data.";
    }
  }

  document.getElementById("pd-compare-btn")?.addEventListener("click", () => {
    const fromV = (document.getElementById("pd-from-ver")?.value || "").trim();
    const toV = (document.getElementById("pd-to-ver")?.value || "").trim();
    const params = new URLSearchParams();
    if (fromV) params.set("from", fromV);
    if (toV) params.set("to", toV);
    const qs = params.toString() ? "?" + params.toString() : "";
    fetchJsonInto(
      "/api/v1/projects/" + encodeURIComponent(projectId) + "/releases/compare" + qs,
      document.getElementById("pd-compare-out")
    );
  });

  document.getElementById("pd-load-attestation-btn")?.addEventListener("click", () => {
    fetchJsonInto(
      "/api/v1/projects/" + encodeURIComponent(projectId) + "/attestation.json",
      document.getElementById("pd-attestation-out")
    );
  });

  document.getElementById("pd-load-stack-btn")?.addEventListener("click", () => {
    fetchJsonInto(
      "/api/v1/projects/" + encodeURIComponent(projectId) + "/stack.json",
      document.getElementById("pd-stack-out")
    );
  });

  document.getElementById("pd-load-context-btn")?.addEventListener("click", () => {
    fetchJsonInto(
      "/api/v1/projects/" + encodeURIComponent(projectId) + "/context.json",
      document.getElementById("pd-context-out")
    );
  });
})();
</script>`;
}
