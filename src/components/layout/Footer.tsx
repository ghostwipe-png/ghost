export function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="mt-auto w-full overflow-x-clip border-t border-slate-800/80 bg-slate-950 text-slate-400">
      <div className="mx-auto w-full max-w-6xl px-4 pt-10 pb-24 md:pb-10">
        {/* Multi-column GitHub-style footer grid */}
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-12">
          {/* Brand & Live Status */}
          <div className="min-w-0 space-y-3 lg:col-span-4">
            <a
              href="/"
              className="inline-flex items-center gap-2 text-sm font-bold tracking-tight text-white"
            >
              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-emerald-500/30 bg-emerald-500/10 text-xs font-extrabold text-emerald-400">
                G
              </span>
              <span>Ghost Platform</span>
            </a>

            <p className="max-w-xs text-xs leading-relaxed text-slate-400">
              Edge-native developer showcase, open-source registry, and API gateway built for speed
              and reliability.
            </p>

            <div>
              <a
                href="/status"
                className="inline-flex items-center gap-2 rounded-full border border-slate-800 bg-slate-900 px-3 py-1 text-xs font-medium text-slate-300 transition hover:border-slate-700 hover:text-white"
              >
                <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400" />
                <span>Operational</span>
              </a>
            </div>
          </div>

          {/* Platform */}
          <div className="min-w-0 space-y-2.5 lg:col-span-2">
            <h3 className="text-xs font-semibold tracking-wider text-slate-200 uppercase">
              Platform
            </h3>
            <ul className="space-y-2 text-xs">
              <li>
                <a href="/projects" className="transition hover:text-white">
                  Explore Projects
                </a>
              </li>
              <li>
                <a href="/feed" className="transition hover:text-white">
                  Activity Feed
                </a>
              </li>
              <li>
                <a href="/studio" className="transition hover:text-white">
                  Creator Studio
                </a>
              </li>
              <li>
                <a href="/search" className="transition hover:text-white">
                  Search Registry
                </a>
              </li>
              <li>
                <a href="/offline" className="transition hover:text-white">
                  Offline Mode
                </a>
              </li>
            </ul>
          </div>

          {/* Developers & API */}
          <div className="min-w-0 space-y-2.5 lg:col-span-3">
            <h3 className="text-xs font-semibold tracking-wider text-slate-200 uppercase">
              Developers &amp; API
            </h3>
            <ul className="space-y-2 text-xs">
              <li>
                <a href="/api/v1/openapi.json" className="transition hover:text-white">
                  OpenAPI 3.1 Spec
                </a>
              </li>
              <li>
                <a href="/settings/keys" className="transition hover:text-white">
                  API Keys &amp; Tokens
                </a>
              </li>
              <li>
                <a href="/status" className="transition hover:text-white">
                  System Health &amp; Telemetry
                </a>
              </li>
              <li>
                <a href="/moderation-log" className="transition hover:text-white">
                  Public Moderation Log
                </a>
              </li>
              <li>
                <a href="/sitemap.xml" className="transition hover:text-white">
                  XML Sitemap
                </a>
              </li>
            </ul>
          </div>

          {/* Contact & Support */}
          <div className="min-w-0 space-y-2.5 lg:col-span-3">
            <h3 className="text-xs font-semibold tracking-wider text-slate-200 uppercase">
              Contact &amp; Support
            </h3>
            <ul className="space-y-2 text-xs">
              <li>
                <a
                  href="mailto:adipotech@gmail.com"
                  className="inline-flex max-w-full items-center gap-2 text-slate-300 transition hover:text-emerald-400"
                >
                  <svg
                    style={{ width: "14px", height: "14px", flexShrink: 0 }}
                    className="text-slate-400"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    aria-hidden="true"
                  >
                    <rect width="20" height="16" x="2" y="4" rx="2" />
                    <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                  </svg>
                  <span className="truncate">adipotech@gmail.com</span>
                </a>
              </li>
              <li>
                <a
                  href="tel:+254112696334"
                  className="inline-flex max-w-full items-center gap-2 text-slate-300 transition hover:text-emerald-400"
                >
                  <svg
                    style={{ width: "14px", height: "14px", flexShrink: 0 }}
                    className="text-slate-400"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    aria-hidden="true"
                  >
                    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                  </svg>
                  <span className="truncate">+254 112 696 334</span>
                </a>
              </li>
              <li>
                <a
                  href="tel:+254116542282"
                  className="inline-flex max-w-full items-center gap-2 text-slate-300 transition hover:text-emerald-400"
                >
                  <svg
                    style={{ width: "14px", height: "14px", flexShrink: 0 }}
                    className="text-slate-400"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    aria-hidden="true"
                  >
                    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                  </svg>
                  <span className="truncate">+254 116 542 282</span>
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Legal & Utility Bar */}
        <div className="mt-8 flex flex-col items-start justify-between gap-4 border-t border-slate-900 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="font-medium text-slate-400">
              &copy; {year} Ghost Platform &middot; AdipoTech
            </span>
            <a href="/status" className="transition hover:text-slate-300">
              Status
            </a>
            <a href="/moderation-log" className="transition hover:text-slate-300">
              Trust &amp; Safety
            </a>
            <a href="/api/v1/openapi.json" className="transition hover:text-slate-300">
              API Docs
            </a>
            <a href="mailto:adipotech@gmail.com" className="transition hover:text-slate-300">
              Contact
            </a>
          </div>

          <div className="flex items-center gap-2.5">
            <a
              href="https://github.com/ghostwipe-png"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="GitHub"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-slate-900 text-slate-300 transition hover:border-slate-700 hover:text-white"
            >
              <svg
                style={{ width: "16px", height: "16px", flexShrink: 0 }}
                className="fill-current"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  fill-rule="evenodd"
                  clip-rule="evenodd"
                  d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
                />
              </svg>
            </a>
            <button
              type="button"
              onclick="window.scrollTo({ top: 0, behavior: 'smooth' })"
              className="rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-700 hover:text-white"
            >
              Top &uarr;
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
