import type { FC, PropsWithChildren } from "hono/jsx";
import { ToastHost } from "./Toast";
import { renderThemeInitScript, renderThemeStyles, renderThemeToggleScript } from "./ThemeToggle";

export type AdminSectionTab =
  "users" | "announcements" | "reviews" | "forums" | "controls" | "audit";

export interface AdminLayoutProps {
  title: string;
  subtitle?: string;
  activeTab: AdminSectionTab;
  viewer: {
    id: string;
    username: string;
    email: string;
  };
  isSuperAdmin: boolean;
  csrfToken?: string;
}

export const AdminLayout: FC<PropsWithChildren<AdminLayoutProps>> = ({
  title,
  subtitle = "Manage accounts, board announcements, reviews, and community discussions",
  activeTab,
  viewer,
  isSuperAdmin,
  csrfToken,
  children
}) => {
  const navItems: Array<{
    key: AdminSectionTab;
    label: string;
    hint: string;
    href: string;
  }> = [
    { key: "users", label: "Users & Accounts", hint: "Roles & access", href: "/admin?tab=users" },
    {
      key: "announcements",
      label: "Board Announcements",
      hint: "Broadcasts & alerts",
      href: "/admin?tab=announcements"
    },
    { key: "reviews", label: "Reviews", hint: "Ratings & feedback", href: "/admin?tab=reviews" },
    {
      key: "forums",
      label: "Forums & Discussions",
      hint: "Open topics",
      href: "/admin?tab=forums"
    },
    {
      key: "controls",
      label: "Platform Controls",
      hint: "System flags",
      href: "/admin?tab=controls"
    },
    { key: "audit", label: "Audit Logs", hint: "Action history", href: "/admin?tab=audit" }
  ];

  return (
    <html lang="en" className="dark">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="robots" content="noindex,nofollow" />
        <meta name="theme-color" content="#070b14" />
        {csrfToken && <meta name="csrf-token" content={csrfToken} />}
        <title>{title} — Ghost Admin</title>
        <link rel="icon" type="image/png" sizes="192x192" href="/icons/icon-192.png" />
        <script dangerouslySetInnerHTML={{ __html: renderThemeInitScript() }} />
        <style dangerouslySetInnerHTML={{ __html: renderThemeStyles() }} />
        <link rel="stylesheet" href="/styles.css" />
      </head>
      <body
        data-authenticated="true"
        data-admin="true"
        className="min-h-screen bg-[#060911] text-slate-100 antialiased selection:bg-emerald-500/30 selection:text-emerald-200"
      >
        {/* Subtle ambient top wash */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 top-0 h-72 bg-gradient-to-b from-emerald-500/[0.06] via-teal-500/[0.02] to-transparent"
        />

        <div className="relative min-h-screen flex flex-col lg:flex-row">
          {/* Dedicated Admin Navigation Rail */}
          <aside className="w-full lg:w-72 shrink-0 bg-slate-950/90 backdrop-blur-xl p-5 lg:p-6 flex flex-col justify-between">
            <div>
              {/* Brand & Clearance Badge */}
              <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900/90 to-emerald-950/40 p-4 shadow-lg shadow-black/30">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-emerald-300">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    {isSuperAdmin ? "Root Super Admin" : "Admin Console"}
                  </span>
                  <span className="text-[11px] font-medium text-slate-400">v2</span>
                </div>

                <div className="mt-3 text-base font-bold tracking-tight text-white">
                  Ghost Governance
                </div>
                <p className="mt-0.5 truncate text-xs text-slate-400" title={viewer.email}>
                  {viewer.email}
                </p>
              </div>

              {/* Navigation Links */}
              <nav
                aria-label="Admin navigation"
                className="mt-6 flex flex-wrap gap-1.5 lg:flex-col lg:gap-1"
              >
                {navItems.map((item) => {
                  const isActive = activeTab === item.key;
                  return (
                    <a
                      key={item.key}
                      href={item.href}
                      className={`group flex items-center justify-between rounded-xl px-3.5 py-2.5 transition-all duration-150 ${
                        isActive
                          ? "bg-gradient-to-r from-emerald-400 to-teal-300 text-slate-950 shadow-md shadow-emerald-500/15"
                          : "text-slate-300 hover:bg-slate-900/90 hover:text-white active:scale-[0.99]"
                      }`}
                    >
                      <span className="text-xs font-semibold tracking-tight">{item.label}</span>
                      <span
                        className={`hidden sm:inline text-[11px] ${
                          isActive
                            ? "text-slate-900/75 font-medium"
                            : "text-slate-500 group-hover:text-slate-400"
                        }`}
                      >
                        {item.hint}
                      </span>
                    </a>
                  );
                })}
              </nav>
            </div>

            {/* Footer Switcher */}
            <div className="mt-8 pt-4 space-y-2">
              <a
                href="/projects"
                className="flex items-center justify-between rounded-xl bg-slate-900/80 px-4 py-2.5 text-xs font-semibold text-slate-200 hover:bg-slate-800/90 hover:text-white transition"
              >
                <span>← Exit to User Platform</span>
                <span className="text-[11px] text-slate-400">/projects</span>
              </a>
            </div>
          </aside>

          {/* Main Workspace Area */}
          <div className="flex-1 flex flex-col min-w-0">
            <header className="sticky top-0 z-20 bg-[#060911]/80 backdrop-blur-xl px-6 py-5 flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2.5">
                  <h1 className="text-xl font-bold tracking-tight text-white truncate">{title}</h1>
                  <span className="hidden sm:inline-flex items-center rounded-md bg-slate-900 px-2 py-0.5 text-[11px] font-medium text-slate-400">
                    {activeTab}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-400 truncate">{subtitle}</p>
              </div>

              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center gap-2 rounded-xl bg-slate-900/90 px-3.5 py-2 text-xs font-medium text-slate-200 shadow-sm">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />@{viewer.username}
                </span>
              </div>
            </header>

            <main className="flex-1 max-w-6xl w-full mx-auto px-6 pb-12 pt-2">{children}</main>
          </div>
        </div>

        <ToastHost />
        <script dangerouslySetInnerHTML={{ __html: renderThemeToggleScript() }} />
      </body>
    </html>
  );
};
