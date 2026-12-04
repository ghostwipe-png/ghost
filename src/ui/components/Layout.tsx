import type { FC, PropsWithChildren } from "hono/jsx";
import { Footer } from "../../components/layout/Footer";
import { HeaderNav } from "./HeaderNav";
import { MobileNav } from "./MobileNav";
import { ReportModal } from "./ReportModal";
import { ToastHost } from "./Toast";
import { LayoutScripts } from "./LayoutScripts";
import { renderThemeInitScript, renderThemeStyles, renderThemeToggleScript } from "./ThemeToggle";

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
  const isAdmin = user?.role === "admin";

  return (
    <html lang="en" className="dark">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <title>{title}</title>
        <meta name="description" content={description} />
        <meta name="theme-color" content="#070b14" />
        <meta name="mobile-web-app-capable" content="yes" />
        <link rel="manifest" href="/manifest.webmanifest" />
        <link rel="icon" type="image/png" sizes="192x192" href="/icons/icon-192.png" />
        <link rel="apple-touch-icon" href="/icons/icon-192.png" />
        {canonicalUrl && <link rel="canonical" href={canonicalUrl} />}
        <script dangerouslySetInnerHTML={{ __html: renderThemeInitScript() }} />
        <style dangerouslySetInnerHTML={{ __html: renderThemeStyles() }} />
        <link rel="stylesheet" href="/styles.css" />
        <script src="https://unpkg.com/htmx.org@2.0.4" defer></script>
        <script src="/app.js" defer></script>
      </head>
      <body
        data-authenticated={isAuthed ? "true" : "false"}
        className="min-h-screen flex flex-col bg-slate-950 text-slate-100"
      >
        {isAdmin && (
          <div className="bg-emerald-950/90 border-b border-emerald-500/30 px-4 py-2 text-xs text-emerald-200">
            <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
              <span>Admin privileges active (@{user?.username})</span>
              <a
                href="/admin"
                className="rounded-md bg-emerald-500 px-3 py-1 font-bold text-slate-950 hover:bg-emerald-400 transition"
              >
                Open Admin Section →
              </a>
            </div>
          </div>
        )}

        <HeaderNav user={user} unreadNotifications={unreadNotifications} />

        <main className="flex-1 max-w-6xl w-full mx-auto px-4 pt-8 pb-12">{children}</main>

        <Footer />

        <MobileNav user={user} />

        <ReportModal />
        <ToastHost />

        <script dangerouslySetInnerHTML={{ __html: renderThemeToggleScript() }} />
        <LayoutScripts />
      </body>
    </html>
  );
};
