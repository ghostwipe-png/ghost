import type { NavUser } from "./Layout";

interface MobileNavProps {
  user?: NavUser | null;
}

export function MobileNav({ user }: MobileNavProps) {
  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-40 bg-slate-950/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <div className="mx-auto flex h-14 max-w-lg items-center justify-around px-2 text-xs font-medium text-slate-300">
        <a href="/" className="px-3 py-1.5 rounded-lg hover:text-white transition">
          Explore
        </a>
        {user ? (
          <>
            <a href="/studio" className="px-3 py-1.5 rounded-lg hover:text-white transition">
              Studio
            </a>
            <a href="/bookmarks" className="px-3 py-1.5 rounded-lg hover:text-white transition">
              Bookmarks
            </a>
            <a href="/notifications" className="px-3 py-1.5 rounded-lg hover:text-white transition">
              Alerts
            </a>
          </>
        ) : (
          <>
            <a href="/login" className="px-3 py-1.5 rounded-lg hover:text-white transition">
              Sign in
            </a>
            <a href="/signup" className="px-3 py-1.5 rounded-lg hover:text-white transition">
              Sign up
            </a>
          </>
        )}
      </div>
    </nav>
  );
}
