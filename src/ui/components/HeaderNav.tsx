import type { NavUser } from "./Layout";
import { ThemeToggle } from "./ThemeToggle";

interface HeaderNavProps {
  user?: NavUser | null;
  unreadNotifications?: number;
}

export function HeaderNav({ user, unreadNotifications = 0 }: HeaderNavProps) {
  return (
    <header className="sticky top-0 z-40 bg-slate-950/90 backdrop-blur">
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
          <ThemeToggle />

          <button
            type="button"
            data-pwa-install-btn
            onclick="window.ghostInstallPwa && window.ghostInstallPwa()"
            className="px-3 py-1.5 rounded-xl text-xs sm:text-sm font-medium bg-slate-900 hover:bg-slate-800 text-emerald-300 transition"
          >
            Install App
          </button>

          {user ? (
            <>
              <a
                href="/notifications"
                className="relative px-3 py-1.5 rounded-xl text-sm bg-slate-900 hover:bg-slate-800 text-slate-200 transition"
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
                className="px-3 py-1.5 rounded-xl text-sm bg-slate-900 hover:bg-slate-800 text-slate-200 transition"
              >
                @{user.username}
              </a>
              <button
                type="button"
                onclick="window.ghostSignOut && window.ghostSignOut()"
                className="px-3 py-1.5 rounded-xl text-sm text-slate-400 hover:text-white transition"
              >
                Sign out
              </button>
            </>
          ) : (
            <>
              <a
                href="/login"
                className="px-3.5 py-1.5 rounded-xl text-sm font-medium bg-emerald-500 text-slate-950 hover:bg-emerald-400 transition"
              >
                Sign in
              </a>
              <a
                href="/signup"
                className="px-3.5 py-1.5 rounded-xl text-sm bg-slate-900 text-slate-300 hover:text-white hover:bg-slate-800 transition"
              >
                Sign up
              </a>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
