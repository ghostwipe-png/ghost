export function Footer() {
  return (
    <footer class="mt-auto border-t border-slate-800/80 bg-slate-950/70 py-8 text-sm text-slate-400">
      <div class="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 sm:flex-row">
        <p class="text-xs text-slate-500">
          Ghost Platform — Edge-first creator showcase &amp; tools.
        </p>
        <div class="flex flex-wrap items-center gap-4 text-xs">
          <a href="/status" class="transition hover:text-slate-200">
            Status
          </a>
          <a href="/api/v1/openapi" class="transition hover:text-slate-200">
            OpenAPI
          </a>
          <a href="/offline" class="transition hover:text-slate-200">
            Offline Mode
          </a>
        </div>
      </div>
    </footer>
  );
}
