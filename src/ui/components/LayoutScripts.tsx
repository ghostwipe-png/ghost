export function LayoutScripts() {
  return (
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
            const activeTheme =
              document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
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
              localStorage.setItem('ghost_theme', activeTheme);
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
  );
}
