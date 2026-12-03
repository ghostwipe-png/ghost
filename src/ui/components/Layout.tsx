import type { FC, PropsWithChildren } from "hono/jsx";
import { ReportModal } from "./ReportModal";
import { ToastHost } from "./Toast";

export interface NavUser {
  id: string;
  username: string;
  display_name: string;
  role: "user" | "moderator" | "admin";
}

export interface LayoutProps {
  title: string;
  description?: string;
  canonicalUrl?: string;
  user?: NavUser | null;
  unreadNotifications?: number;
}

export const Layout: FC<PropsWithChildren<LayoutProps>> = ({
  title,
  description = "Discover, review, and share developer projects on Ghost.",
  canonicalUrl,
  user,
  unreadNotifications = 0,
  children
}) => {
  const isAuthed = Boolean(user);

  return (
    <html lang="en" className="dark">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <title>{title}</title>
        <meta name="description" content={description} />
        <meta name="theme-color" content="#020617" />
        <meta name="mobile-web-app-capable" content="yes" />
        <link rel="manifest" href="/manifest.webmanifest" />
        <link rel="icon" type="image/png" sizes="192x192" href="/icons/icon-192.png" />
        <link rel="apple-touch-icon" href="/icons/icon-192.png" />
        {canonicalUrl && <link rel="canonical" href={canonicalUrl} />}
        <link rel="stylesheet" href="/styles.css" />
        <script src="https://unpkg.com/htmx.org@2.0.4" defer></script>
        <script src="/app.js" defer></script>
      </head>
      <body
        data-authenticated={isAuthed ? "true" : "false"}
        className="min-h-screen flex flex-col bg-slate-950 text-slate-100"
      >
        <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
          <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-6">
              <a
                href="/"
                className="flex items-center gap-2 font-bold text-lg tracking-tight text-white"
              >
                <span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-400" />
                <span>Ghost</span>
              </a>
              <nav className="hidden md:flex items-center gap-5 text-sm text-slate-300">
                <a href="/" className="hover:text-white transition">
                  Explore
                </a>
                {user && (
                  <>
                    <a href="/studio" className="hover:text-white transition">
                      Studio
                    </a>
                    <a href="/bookmarks" className="hover:text-white transition">
                      Bookmarks
                    </a>
                    <a href="/settings/keys" className="hover:text-white transition">
                      API Keys
                    </a>
                  </>
                )}
                {(user?.role === "moderator" || user?.role === "admin") && (
                  <a
                    href="/admin/moderation"
                    className="text-amber-300 hover:text-amber-200 transition"
                  >
                    Moderation
                  </a>
                )}
              </nav>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              <button
                type="button"
                data-pwa-install-btn
                onclick="window.ghostInstallPwa && window.ghostInstallPwa()"
                className="px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium bg-slate-900 border border-slate-700 hover:border-emerald-500/60 text-emerald-300 transition"
              >
                Install App
              </button>

              {user ? (
                <>
                  <a
                    href="/notifications"
                    className="relative px-3 py-1.5 rounded-lg text-sm bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-200"
                  >
                    Alerts
                    {unreadNotifications > 0 && (
                      <span className="ml-1.5 px-1.5 py-0.5 text-xs rounded-full bg-emerald-500 text-slate-950 font-semibold">
                        {unreadNotifications}
                      </span>
                    )}
                  </a>
                  <a
                    href={`/u/${user.username}`}
                    className="px-3 py-1.5 rounded-lg text-sm bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-200"
                  >
                    @{user.username}
                  </a>
                  <button
                    type="button"
                    onclick="window.ghostSignOut && window.ghostSignOut()"
                    className="px-3 py-1.5 rounded-lg text-sm text-slate-400 hover:text-white"
                  >
                    Sign out
                  </button>
                </>
              ) : (
                <>
                  <a
                    href="/login"
                    className="px-3.5 py-1.5 rounded-lg text-sm font-medium bg-emerald-500 text-slate-950 hover:bg-emerald-400 transition"
                  >
                    Sign in
                  </a>
                  <a
                    href="/signup"
                    className="px-3.5 py-1.5 rounded-lg text-sm text-slate-300 hover:text-white border border-slate-800 hover:border-slate-700 transition"
                  >
                    Sign up
                  </a>
                </>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 max-w-6xl w-full mx-auto px-4 pt-8 pb-24 md:pb-8">{children}</main>

        <footer className="border-t border-slate-900 pt-8 pb-24 md:pb-8 text-center text-xs text-slate-500">
          <div className="max-w-6xl mx-auto px-4 flex flex-wrap items-center justify-between gap-4">
            <span>Ghost Edge Developer Platform</span>
            <div className="flex items-center gap-4">
              <a href="/api/v1/openapi.json" className="hover:text-slate-300">
                OpenAPI 3.1
              </a>
              <a href="/sitemap.xml" className="hover:text-slate-300">
                Sitemap
              </a>
            </div>
          </div>
        </footer>

        {/* Android PWA bottom navigation */}
        <nav
          aria-label="Mobile navigation"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-800/90 bg-slate-950/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
        >
          <div className="mx-auto flex h-14 max-w-lg items-center justify-around px-2 text-xs font-medium text-slate-300">
            <a href="/" className="px-3 py-1.5 rounded-lg hover:text-white">
              Explore
            </a>
            {user ? (
              <>
                <a href="/studio" className="px-3 py-1.5 rounded-lg hover:text-white">
                  Studio
                </a>
                <a href="/bookmarks" className="px-3 py-1.5 rounded-lg hover:text-white">
                  Bookmarks
                </a>
                <a href="/notifications" className="px-3 py-1.5 rounded-lg hover:text-white">
                  Alerts
                </a>
              </>
            ) : (
              <>
                <a href="/login" className="px-3 py-1.5 rounded-lg hover:text-white">
                  Sign in
                </a>
                <a href="/signup" className="px-3 py-1.5 rounded-lg hover:text-white">
                  Sign up
                </a>
              </>
            )}
          </div>
        </nav>

        <ReportModal />
        <ToastHost />

        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function () {
                const isStandalone =
                  window.matchMedia('(display-mode: standalone)').matches ||
                  window.navigator.standalone === true;
                if (isStandalone) {
                  document.querySelectorAll('[data-pwa-install-btn]').forEach(function (btn) {
                    btn.classList.add('hidden');
                  });
                }
                document.addEventListener('ghost:pwa-installed', function () {
                  document.querySelectorAll('[data-pwa-install-btn]').forEach(function (btn) {
                    btn.classList.add('hidden');
                  });
                });
              })();

              function ghostGetCsrfToken() {
                const names = ['__Host-ghost_csrf', 'ghost_csrf'];
                for (const part of document.cookie.split(';')) {
                  const idx = part.indexOf('=');
                  if (idx === -1) continue;
                  const k = part.slice(0, idx).trim();
                  if (names.includes(k)) return decodeURIComponent(part.slice(idx + 1).trim());
                }
                return '';
              }

              window.ghostSignOut = async function () {
                const csrf = ghostGetCsrfToken();
                try {
                  await fetch('/api/v1/auth/logout', {
                    method: 'POST',
                    cache: 'no-store',
                    credentials: 'same-origin',
                    headers: {
                      'Content-Type': 'application/json',
                      'X-Requested-With': 'XMLHttpRequest',
                      ...(csrf ? { 'x-csrf-token': csrf } : {})
                    }
                  });
                } catch {}
                try {
                  localStorage.clear();
                  sessionStorage.clear();
                } catch {}
                location.replace('/');
              };

              window.addEventListener('pageshow', function (event) {
                if (event.persisted && document.body && document.body.dataset.authenticated === 'true') {
                  location.replace('/');
                }
              });
            `
          }}
        />
      </body>
    </html>
  );
};
