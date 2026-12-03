export function ThemeToggle() {
  return (
    <button
      type="button"
      aria-label="Toggle color theme"
      title="Toggle theme"
      onclick="
        const html = document.documentElement;
        const next = html.dataset.theme === 'light' ? 'dark' : 'light';
        html.dataset.theme = next;
        try { localStorage.setItem('ghost-theme', next); } catch {}
      "
      class="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-800 bg-slate-900/80 text-slate-200 transition hover:border-slate-700 hover:bg-slate-800"
    >
      <span aria-hidden="true" class="text-sm font-medium">
        ◐
      </span>
    </button>
  );
}
