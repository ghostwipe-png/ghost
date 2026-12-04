export function renderStudioReleaseWorkbench(props: {
  projectId: string;
  projectSlug: string;
  currentVersion: string;
  csrfToken?: string;
}): string {
  const esc = (v: string) =>
    v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  return `
<section id="ghost-release-workbench"
  data-project-id="${esc(props.projectId)}"
  data-project-slug="${esc(props.projectSlug)}"
  data-csrf="${esc(props.csrfToken ?? "")}"
  style="border-radius:18px;background:#0f172a;color:#f8fafc;padding:20px;display:grid;gap:16px;">
  <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
    <div>
      <h2 style="margin:0;font-size:17px;font-weight:600;">Release Gate &amp; Edge Control</h2>
      <p style="margin:4px 0 0;font-size:13px;color:#94a3b8;">
        Active version: <strong id="rw-current-ver" style="color:#34d399;">v${esc(props.currentVersion)}</strong>
      </p>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;">
      <button type="button" id="rw-purge-btn"
        style="border:0;border-radius:10px;padding:8px 12px;background:#1e293b;color:#e2e8f0;font-size:12px;font-weight:600;cursor:pointer;">
        Purge Edge Cache
      </button>
      <a href="/api/v1/projects/${encodeURIComponent(props.projectId)}/releases.md" target="_blank" rel="noopener"
        style="border-radius:10px;padding:8px 12px;background:#1e293b;color:#34d399;font-size:12px;font-weight:600;text-decoration:none;">
        releases.md ↗
      </a>
    </div>
  </div>

  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;">
    <label style="display:grid;gap:6px;font-size:12px;color:#cbd5e1;">
      Candidate Version
      <input id="rw-version" type="text" placeholder="e.g. 1.4.0"
        style="border:0;border-radius:10px;padding:10px 12px;background:#1e293b;color:#f8fafc;font-size:14px;outline:0;" />
    </label>
    <label style="display:flex;align-items:center;gap:8px;font-size:13px;color:#cbd5e1;padding-top:20px;cursor:pointer;">
      <input id="rw-breaking" type="checkbox" style="accent-color:#f59e0b;width:16px;height:16px;" />
      Mark as Breaking Release
    </label>
  </div>

  <label style="display:grid;gap:6px;font-size:12px;color:#cbd5e1;">
    Release Changelog
    <textarea id="rw-changelog" rows="3" placeholder="Summarize changes, migrations, or fixes..."
      style="border:0;border-radius:10px;padding:10px 12px;background:#1e293b;color:#f8fafc;font-size:13px;outline:0;resize:vertical;"></textarea>
  </label>

  <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
    <button type="button" id="rw-check-btn"
      style="border:0;border-radius:10px;padding:10px 14px;background:#1e293b;color:#f8fafc;font-size:13px;font-weight:600;cursor:pointer;">
      Run Gate Check
    </button>
    <button type="button" id="rw-promote-btn"
      style="border:0;border-radius:10px;padding:10px 16px;background:#10b981;color:#022c22;font-size:13px;font-weight:700;cursor:pointer;">
      Promote Release
    </button>
    <button type="button" id="rw-rollback-btn"
      style="border:0;border-radius:10px;padding:10px 14px;background:rgba(244,63,94,0.16);color:#fda4af;font-size:13px;font-weight:600;cursor:pointer;margin-left:auto;">
      Rollback Previous
    </button>
  </div>

  <div id="rw-output" aria-live="polite"
    style="display:none;border-radius:12px;padding:12px 14px;background:#020617;font-size:13px;line-height:1.5;"></div>
</section>

<script>
(() => {
  const root = document.getElementById("ghost-release-workbench");
  if (!root) return;
  const projectId = root.dataset.projectId;
  const csrf = root.dataset.csrf || "";
  const out = document.getElementById("rw-output");
  const verInput = document.getElementById("rw-version");
  const logInput = document.getElementById("rw-changelog");
  const breakInput = document.getElementById("rw-breaking");
  const curVerEl = document.getElementById("rw-current-ver");

  const showResult = (ok, title, lines) => {
    out.style.display = "block";
    out.style.color = ok ? "#a7f3d0" : "#fecdd3";
    out.innerHTML = "<strong>" + title + "</strong>" + (lines.length ? "<ul style='margin:6px 0 0 18px;padding:0;'>" + lines.map(l => "<li>" + l + "</li>").join("") + "</ul>" : "");
  };

  const runGate = async (promote) => {
    const res = await fetch("/api/v1/projects/" + encodeURIComponent(projectId) + "/releases/gate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(csrf ? { "X-CSRF-Token": csrf } : {})
      },
      body: JSON.stringify({
        version: verInput.value,
        changelog: logInput.value,
        breaking: breakInput.checked,
        promote
      })
    });
    const data = await res.json();
    const checks = (data.checks || []).map(c => (c.passed ? "✓ " : "✕ ") + c.name + ": " + c.detail);
    if (data.promoted && data.release) {
      curVerEl.textContent = "v" + data.release.version;
      verInput.value = "";
      logInput.value = "";
      showResult(true, "Release v" + data.release.version + " promoted live", checks);
    } else if (data.gate_passed) {
      showResult(true, "Gate passed — ready to promote", checks);
    } else {
      showResult(false, "Gate blocked promotion", checks.length ? checks : [data.message || "Validation failed"]);
    }
  };

  document.getElementById("rw-check-btn")?.addEventListener("click", () => runGate(false));
  document.getElementById("rw-promote-btn")?.addEventListener("click", () => runGate(true));

  document.getElementById("rw-purge-btn")?.addEventListener("click", async () => {
    const res = await fetch("/api/v1/projects/" + encodeURIComponent(projectId) + "/cache/purge", {
      method: "POST",
      headers: csrf ? { "X-CSRF-Token": csrf } : {}
    });
    const data = await res.json();
    showResult(res.ok, res.ok ? "Edge cache purged" : "Cache purge failed", [
      "Purged keys: " + (Array.isArray(data.purged) ? data.purged.length : 0)
    ]);
  });

  document.getElementById("rw-rollback-btn")?.addEventListener("click", async () => {
    const res = await fetch("/api/v1/projects/" + encodeURIComponent(projectId) + "/releases/rollback", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(csrf ? { "X-CSRF-Token": csrf } : {})
      },
      body: JSON.stringify({})
    });
    const data = await res.json();
    if (res.ok && data.rolled_back_to) {
      curVerEl.textContent = "v" + data.rolled_back_to;
      showResult(true, "Rolled back to v" + data.rolled_back_to, []);
    } else {
      showResult(false, "Rollback unavailable", [data.message || data.error || "No earlier version found"]);
    }
  });
})();
</script>`;
}
