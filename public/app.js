(function () {
  function showToast(message, isError) {
    const host = document.getElementById("ghost-toast-host");
    if (!host) return;
    const el = document.createElement("div");
    el.className =
      "pointer-events-auto px-4 py-3 rounded-xl border text-sm shadow-lg transition-opacity duration-200 " +
      (isError
        ? "bg-rose-950/95 border-rose-700 text-rose-100"
        : "bg-slate-900/95 border-slate-700 text-slate-100");
    el.textContent = message;
    host.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      setTimeout(() => el.remove(), 220);
    }, 3200);
  }

  window.ghostToast = showToast;

  // HTMX CSRF header injection for same-origin mutations
  document.addEventListener("htmx:configRequest", function (evt) {
    const verb = (evt.detail.verb || "").toUpperCase();
    if (["POST", "PUT", "PATCH", "DELETE"].includes(verb)) {
      evt.detail.headers["X-Requested-With"] = "XMLHttpRequest";
    }
  });

  document.addEventListener("htmx:responseError", function (evt) {
    try {
      const parsed = JSON.parse(evt.detail.xhr.responseText || "{}");
      showToast(parsed.error || "Request failed", true);
    } catch {
      showToast("Request failed", true);
    }
  });

  // Report modal helpers
  window.openReportModal = function (targetType, targetId) {
    const modal = document.getElementById("ghost-report-modal");
    if (!modal) return;
    document.getElementById("report-target-type").value = targetType;
    document.getElementById("report-target-id").value = targetId;
    modal.classList.remove("hidden");
  };

  window.closeReportModal = function () {
    const modal = document.getElementById("ghost-report-modal");
    if (modal) modal.classList.add("hidden");
  };

  window.submitReportForm = async function (evt) {
    evt.preventDefault();
    const target_type = document.getElementById("report-target-type").value;
    const target_id = document.getElementById("report-target-id").value;
    const reason = document.getElementById("report-reason").value;
    const note = document.getElementById("report-note").value;

    const res = await fetch("/api/v1/reports", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Requested-With": "XMLHttpRequest"
      },
      body: JSON.stringify({ target_type, target_id, reason, note })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showToast(data.error || "Could not submit report", true);
      return;
    }
    showToast("Report submitted for moderation review", false);
    window.closeReportModal();
  };

  // Direct R2 upload helper
  window.uploadMediaFile = async function (fileInputId, kind, onComplete) {
    const input = document.getElementById(fileInputId);
    if (!input || !input.files || !input.files[0]) {
      showToast("Choose an image first", true);
      return;
    }
    const file = input.files[0];

    const signRes = await fetch("/api/v1/uploads/sign", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Requested-With": "XMLHttpRequest"
      },
      body: JSON.stringify({ kind })
    });
    const signData = await signRes.json().catch(() => ({}));
    if (!signRes.ok) {
      showToast(signData.error || "Failed to sign upload", true);
      return;
    }

    const putRes = await fetch(signData.uploadUrl, {
      method: "PUT",
      headers: {
        "Content-Type": file.type || "application/octet-stream",
        "X-Requested-With": "XMLHttpRequest"
      },
      body: file
    });
    const putData = await putRes.json().catch(() => ({}));
    if (!putRes.ok) {
      showToast(putData.error || "Upload failed", true);
      return;
    }

    const confirmRes = await fetch("/api/v1/uploads/confirm", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Requested-With": "XMLHttpRequest"
      },
      body: JSON.stringify({ upload_id: signData.uploadId })
    });
    const confirmData = await confirmRes.json().catch(() => ({}));
    if (!confirmRes.ok) {
      showToast(confirmData.error || "Failed to confirm upload", true);
      return;
    }

    showToast("Image uploaded to R2", false);
    if (typeof onComplete === "function") {
      onComplete(confirmData.url);
    }
  };

  // PWA install prompt & standalone display handling (Android-friendly)
  let deferredInstallPrompt = null;

  window.addEventListener("beforeinstallprompt", function (evt) {
    evt.preventDefault();
    deferredInstallPrompt = evt;
    document.documentElement.dataset.pwaInstallable = "true";
    document.dispatchEvent(new CustomEvent("ghost:pwa-install-available"));
  });

  window.addEventListener("appinstalled", function () {
    deferredInstallPrompt = null;
    document.documentElement.dataset.pwaInstallable = "false";
    showToast("Ghost installed on device", false);
    document.dispatchEvent(new CustomEvent("ghost:pwa-installed"));
  });

  window.ghostInstallPwa = async function () {
    if (!deferredInstallPrompt) {
      showToast("Use browser menu to add Ghost to Home screen", false);
      return false;
    }
    deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    document.documentElement.dataset.pwaInstallable = "false";
    if (choice && choice.outcome === "accepted") {
      showToast("Installing Ghost...", false);
      return true;
    }
    return false;
  };

  // Connectivity state
  function syncNetworkState() {
    const online = navigator.onLine;
    document.documentElement.dataset.online = online ? "true" : "false";
  }

  window.addEventListener("offline", function () {
    syncNetworkState();
    showToast("You are offline — cached views remain available", true);
  });

  window.addEventListener("online", function () {
    syncNetworkState();
    showToast("Back online", false);
  });

  syncNetworkState();

  // Register Service Worker for root scope
  if ("serviceWorker" in navigator && window.isSecureContext) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(function (err) {
        console.error("Service worker registration failed:", err);
      });
    });
  }
})();
