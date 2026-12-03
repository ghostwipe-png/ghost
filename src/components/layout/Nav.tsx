export interface NavProps {
  currentPath?: string;
  user?: { id: string; username?: string | null; email?: string | null } | null;
}

const NAV_ITEMS = [
  { href: "/", label: "Home" },
  { href: "/projects", label: "Projects" },
  { href: "/feed", label: "Feed" },
  { href: "/studio", label: "Studio" }
];

function isActivePath(currentPath: string, href: string): boolean {
  if (href === "/") return currentPath === "/";
  return currentPath === href || currentPath.startsWith(`${href}/`);
}

export function Nav({ currentPath = "/", user = null }: NavProps) {
  const items = user ? [...NAV_ITEMS, { href: "/bookmarks", label: "Saved" }] : NAV_ITEMS;

  return (
    <>
      {/* Desktop navigation */}
      <nav aria-label="Primary navigation" class="hidden items-center gap-1.5 md:flex">
        {items.map((item) => {
          const active = isActivePath(currentPath, item.href);
          return (
            <a
              href={item.href}
              aria-current={active ? "page" : undefined}
              class={`rounded-xl px-3 py-1.5 text-sm font-medium transition ${
                active
                  ? "bg-slate-800 text-white"
                  : "text-slate-300 hover:bg-slate-900 hover:text-white"
              }`}
            >
              {item.label}
            </a>
          );
        })}
      </nav>

      {/* Android PWA bottom navigation bar */}
      <nav
        aria-label="Mobile navigation"
        class="fixed inset-x-0 bottom-0 z-40 border-t border-slate-800/90 bg-slate-950/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      >
        <div class="mx-auto flex h-14 max-w-lg items-center justify-around px-2">
          {items.map((item) => {
            const active = isActivePath(currentPath, item.href);
            return (
              <a
                href={item.href}
                aria-current={active ? "page" : undefined}
                class={`flex min-w-[3.5rem] flex-col items-center justify-center rounded-xl px-2.5 py-1.5 text-xs font-medium transition ${
                  active ? "bg-slate-800/90 text-white" : "text-slate-400 hover:text-slate-100"
                }`}
              >
                <span>{item.label}</span>
              </a>
            );
          })}
        </div>
      </nav>
    </>
  );
}
