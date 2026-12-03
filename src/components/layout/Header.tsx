import { Nav } from "./Nav";
import { ThemeToggle } from "./ThemeToggle";

export interface HeaderProps {
  currentPath?: string;
  user?: { id: string; username?: string | null; email?: string | null } | null;
}

export function Header({ currentPath = "/", user = null }: HeaderProps) {
  return (
    <header class="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
      <div class="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
        <a
          href="/"
          class="flex items-center gap-2.5 text-base font-semibold tracking-tight text-slate-100"
        >
          <span class="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-800 text-sm font-bold text-white">
            G
          </span>
          <span>Ghost</span>
        </a>

        <Nav currentPath={currentPath} user={user} />

        <div class="flex items-center gap-2">
          <button
            type="button"
            data-pwa-install-btn
            onclick="window.ghostInstallPwa && window.ghostInstallPwa()"
            class="hidden rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-100 transition hover:bg-slate-700"
          >
            Install App
          </button>

          <ThemeToggle />

          {user ? (
            <a
              href="/account"
              class="rounded-xl border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-700"
            >
              {user.username || user.email || "Account"}
            </a>
          ) : (
            <a
              href="/auth/login"
              class="rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-white"
            >
              Sign in
            </a>
          )}
        </div>
      </div>
    </header>
  );
}
