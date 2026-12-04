export function renderThemeInitScript(): string {
  return `
    (function () {
      try {
        var saved = localStorage.getItem('ghost_theme');
        if (!saved) {
          var m = document.cookie.match(/(?:^|;\\s*)ghost_theme=(dark|light)(?:;|$)/);
          if (m) saved = m[1];
        }
        var theme = saved === 'light' ? 'light' : 'dark';
        var root = document.documentElement;
        root.setAttribute('data-theme', theme);
        root.classList.toggle('dark', theme === 'dark');
        root.classList.toggle('light', theme === 'light');
        root.style.colorScheme = theme;
      } catch (e) {}
    })();
  `;
}

export function renderThemeStyles(): string {
  return `
    :root,
    html[data-theme="dark"] {
      --ghost-bg: #070b14;
      --ghost-surface: #0e1525;
      --ghost-surface-elevated: #141e33;
      --ghost-surface-inset: #090e1a;
      --ghost-text: #f1f5f9;
      --ghost-text-secondary: #cbd5e1;
      --ghost-text-muted: #94a3b8;
      --ghost-accent: #10b981;
      --ghost-accent-hover: #34d399;
      --ghost-accent-soft: rgba(16, 185, 129, 0.12);
      --ghost-accent-text: #34d399;
      --ghost-shadow-card: 0 12px 32px -12px rgba(0, 0, 0, 0.55), 0 2px 6px -1px rgba(0, 0, 0, 0.35);
      --ghost-shadow-float: 0 20px 44px -14px rgba(0, 0, 0, 0.68);
    }

    html[data-theme="light"] {
      --ghost-bg: #f4f6fa;
      --ghost-surface: #ffffff;
      --ghost-surface-elevated: #eef2f7;
      --ghost-surface-inset: #f8fafc;
      --ghost-text: #0f172a;
      --ghost-text-secondary: #1e293b;
      --ghost-text-muted: #475569;
      --ghost-accent: #059669;
      --ghost-accent-hover: #10b981;
      --ghost-accent-soft: rgba(5, 150, 105, 0.1);
      --ghost-accent-text: #047857;
      --ghost-shadow-card: 0 10px 28px -10px rgba(15, 23, 42, 0.08), 0 2px 6px -1px rgba(15, 23, 42, 0.04);
      --ghost-shadow-float: 0 18px 38px -12px rgba(15, 23, 42, 0.14);
    }

    body {
      background-color: var(--ghost-bg) !important;
      color: var(--ghost-text) !important;
      transition: background-color 180ms ease, color 180ms ease;
    }

    /* Remove borderlines across cards, panels, buttons, navbars, and inputs */
    header,
    nav,
    footer,
    section,
    article,
    aside,
    form,
    .rounded-2xl,
    .rounded-xl,
    .rounded-lg,
    input,
    textarea,
    select,
    pre,
    code {
      border-color: transparent !important;
      --tw-border-opacity: 0 !important;
    }

    /* Elevated card beauty */
    section.rounded-2xl,
    article.rounded-2xl,
    aside > div.rounded-2xl,
    form.rounded-2xl,
    div.rounded-2xl.bg-slate-900,
    div.rounded-2xl.bg-slate-900\\/60 {
      background-color: var(--ghost-surface) !important;
      box-shadow: var(--ghost-shadow-card);
      border-radius: 1.125rem;
    }

    .rounded-xl.bg-slate-950,
    .rounded-lg.bg-slate-900,
    .rounded-lg.bg-slate-950 {
      background-color: var(--ghost-surface-inset) !important;
      box-shadow: inset 0 1px 2px rgba(15, 23, 42, 0.06);
    }

    .bg-slate-950,
    .bg-slate-950\\/90,
    .bg-slate-950\\/95 {
      background-color: var(--ghost-bg) !important;
    }

    .bg-slate-900,
    .bg-slate-900\\/60 {
      background-color: var(--ghost-surface) !important;
    }

    .bg-slate-800,
    .bg-slate-800\\/80 {
      background-color: var(--ghost-surface-elevated) !important;
    }

    .hover\\:bg-slate-700:hover,
    .hover\\:bg-slate-800:hover,
    .hover\\:bg-slate-800\\/80:hover {
      background-color: var(--ghost-accent-soft) !important;
    }

    input,
    textarea,
    select {
      background-color: var(--ghost-surface-inset) !important;
      color: var(--ghost-text) !important;
      box-shadow: inset 0 0 0 1px rgba(148, 163, 184, 0.16);
    }

    input:focus,
    textarea:focus,
    select:focus {
      outline: none !important;
      box-shadow: 0 0 0 2px var(--ghost-accent) !important;
    }

    /* Theme-aware typography */
    html[data-theme="light"] .text-white {
      color: var(--ghost-text) !important;
    }

    html[data-theme="light"] .text-slate-100,
    html[data-theme="light"] .text-slate-200 {
      color: var(--ghost-text-secondary) !important;
    }

    html[data-theme="light"] .text-slate-300 {
      color: var(--ghost-text-secondary) !important;
    }

    html[data-theme="light"] .text-slate-400,
    html[data-theme="light"] .text-slate-500 {
      color: var(--ghost-text-muted) !important;
    }

    html[data-theme="light"] .text-emerald-400,
    html[data-theme="light"] .text-emerald-300,
    html[data-theme="light"] .text-emerald-200 {
      color: var(--ghost-accent-text) !important;
    }

    html[data-theme="light"] .bg-emerald-950\\/70,
    html[data-theme="light"] .bg-emerald-950\\/60,
    html[data-theme="light"] .bg-emerald-500\\/15,
    html[data-theme="light"] .bg-emerald-500\\/10 {
      background-color: var(--ghost-accent-soft) !important;
    }

    html[data-theme="light"] .bg-rose-950,
    html[data-theme="light"] .bg-rose-500\\/10 {
      background-color: rgba(225, 29, 72, 0.09) !important;
    }

    html[data-theme="light"] .text-rose-200,
    html[data-theme="light"] .text-rose-300,
    html[data-theme="light"] .text-rose-400 {
      color: #be123c !important;
    }

    html[data-theme="light"] .bg-amber-500\\/20,
    html[data-theme="light"] .bg-amber-500\\/15,
    html[data-theme="light"] .bg-amber-500\\/10 {
      background-color: rgba(217, 119, 6, 0.11) !important;
    }

    html[data-theme="light"] .text-amber-300,
    html[data-theme="light"] .text-amber-200 {
      color: #b45309 !important;
    }

    html[data-theme="light"] .prose-ghost,
    html[data-theme="light"] .prose-ghost p,
    html[data-theme="light"] .prose-ghost li,
    html[data-theme="light"] .prose-ghost h1,
    html[data-theme="light"] .prose-ghost h2,
    html[data-theme="light"] .prose-ghost h3,
    html[data-theme="light"] .prose-ghost h4 {
      color: var(--ghost-text-secondary) !important;
    }
  `;
}

export function ThemeToggle() {
  return (
    <button
      type="button"
      id="ghost-theme-toggle"
      aria-label="Toggle dark or light theme"
      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-800 text-slate-200 hover:bg-slate-700 transition cursor-pointer"
    >
      <span id="ghost-theme-icon" aria-hidden="true">
        ☀
      </span>
      <span id="ghost-theme-label">Light</span>
    </button>
  );
}

export function renderThemeToggleScript(): string {
  return `
    (function () {
      function currentTheme() {
        return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
      }

      function syncButton(theme) {
        var icon = document.getElementById('ghost-theme-icon');
        var label = document.getElementById('ghost-theme-label');
        var metaTheme = document.querySelector('meta[name="theme-color"]');
        if (theme === 'light') {
          if (icon) icon.textContent = '☾';
          if (label) label.textContent = 'Dark';
          if (metaTheme) metaTheme.setAttribute('content', '#f4f6fa');
        } else {
          if (icon) icon.textContent = '☀';
          if (label) label.textContent = 'Light';
          if (metaTheme) metaTheme.setAttribute('content', '#070b14');
        }
      }

      function applyTheme(theme) {
        var next = theme === 'light' ? 'light' : 'dark';
        var root = document.documentElement;
        root.setAttribute('data-theme', next);
        root.classList.toggle('dark', next === 'dark');
        root.classList.toggle('light', next === 'light');
        root.style.colorScheme = next;
        try {
          localStorage.setItem('ghost_theme', next);
          document.cookie = 'ghost_theme=' + next + '; path=/; max-age=31536000; SameSite=Lax';
        } catch (e) {}
        syncButton(next);
        window.dispatchEvent(new CustomEvent('ghost:theme-change', { detail: { theme: next } }));
      }

      syncButton(currentTheme());

      document.addEventListener('click', function (e) {
        var btn = e.target && e.target.closest ? e.target.closest('#ghost-theme-toggle') : null;
        if (!btn) return;
        applyTheme(currentTheme() === 'dark' ? 'light' : 'dark');
      });
    })();
  `;
}
