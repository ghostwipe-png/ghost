import type { Child } from "hono/jsx";
import { Header, type HeaderProps } from "./Header";
import { Footer } from "./Footer";

export interface BaseProps extends HeaderProps {
  title?: string;
  description?: string;
  children?: Child;
  hideChrome?: boolean;
}

export function Base({
  title = "Ghost Platform",
  description = "Discover, publish, and track projects on Ghost.",
  currentPath = "/",
  user = null,
  hideChrome = false,
  children
}: BaseProps) {
  const fullTitle = title.includes("Ghost") ? title : `${title} — Ghost`;

  return (
    <html lang="en" data-theme="dark">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <title>{fullTitle}</title>
        <meta name="description" content={description} />
        <meta name="theme-color" content="#0b0f17" />
        <meta name="mobile-web-app-capable" content="yes" />
        <link rel="manifest" href="/manifest.webmanifest" />
        <link rel="icon" type="image/png" sizes="192x192" href="/icons/icon-192.png" />
        <link rel="apple-touch-icon" href="/icons/icon-192.png" />
        <link rel="stylesheet" href="/styles.css" />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function () {
                try {
                  var saved = localStorage.getItem('ghost-theme');
                  if (saved === 'light' || saved === 'dark') {
                    document.documentElement.dataset.theme = saved;
                  }
                } catch {}
                document.addEventListener('ghost:pwa-install-available', function () {
                  document.querySelectorAll('[data-pwa-install-btn]').forEach(function (btn) {
                    btn.classList.remove('hidden');
                  });
                });
                document.addEventListener('ghost:pwa-installed', function () {
                  document.querySelectorAll('[data-pwa-install-btn]').forEach(function (btn) {
                    btn.classList.add('hidden');
                  });
                });
              })();
            `
          }}
        />
      </head>
      <body class="flex min-h-screen flex-col bg-slate-950 text-slate-100 antialiased selection:bg-slate-700 selection:text-white">
        {!hideChrome && <Header currentPath={currentPath} user={user} />}

        <main
          class={`mx-auto w-full max-w-6xl flex-1 px-4 pt-6 ${
            hideChrome ? "pb-6" : "pb-20 md:pb-6"
          }`}
        >
          {children}
        </main>

        {!hideChrome && <Footer />}

        <div
          id="ghost-toast-host"
          aria-live="polite"
          class={`pointer-events-none fixed right-4 z-50 flex max-w-sm flex-col gap-2 ${
            hideChrome ? "bottom-4" : "bottom-20 md:bottom-4"
          }`}
        />

        <script src="/app.js" defer></script>
      </body>
    </html>
  );
}
