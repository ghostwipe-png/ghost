import { Hono } from "hono";
import type { Env } from "../../env.d";
import type { AuthContext } from "../../middleware/auth";
import { Layout } from "../../ui/components/Layout";

export const authLoginPageRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

authLoginPageRoutes.get("/login", async (c) => {
  const existingUser = c.get("auth")?.user;
  if (existingUser) {
    return c.redirect("/studio");
  }

  const nextUrl = c.req.query("next") || "/studio";

  return c.html(
    <Layout title="Sign In — Ghost">
      <div className="max-w-md mx-auto py-8">
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-5">
          <div>
            <h1 className="text-2xl font-bold text-white">Sign In</h1>
            <p className="text-sm text-slate-400 mt-1">
              Access Creator Studio, publish projects, and manage API keys.
            </p>
          </div>

          <form id="login-form" className="space-y-4">
            <div>
              <label
                htmlFor="login-email"
                className="block text-xs font-medium text-slate-300 mb-1"
              >
                Email
              </label>
              <input
                id="login-email"
                name="email"
                type="email"
                required
                autocomplete="email"
                placeholder="you@example.com"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="login-password"
                  className="block text-xs font-medium text-slate-300"
                >
                  Password
                </label>
                <a href="/reset-password" className="text-xs text-emerald-400 hover:underline">
                  Forgot password?
                </a>
              </div>
              <input
                id="login-password"
                name="password"
                type="password"
                required
                autocomplete="current-password"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-300 select-none cursor-pointer">
              <input
                id="login-remember"
                name="remember_me"
                type="checkbox"
                className="rounded border-slate-700 bg-slate-950 text-emerald-500 focus:ring-emerald-500"
              />
              <span>Remember me on this device</span>
            </label>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl text-sm font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400"
            >
              Sign In
            </button>
          </form>

          <div className="pt-3 border-t border-slate-800 text-xs text-slate-400 flex items-center justify-between">
            <span>Need an account?</span>
            <a href="/signup" className="text-emerald-400 font-medium hover:underline">
              Create account
            </a>
          </div>
        </div>

        <script
          dangerouslySetInnerHTML={{
            __html: `
              function getCsrfToken() {
                const names = ['__Host-ghost_csrf', 'ghost_csrf'];
                for (const part of document.cookie.split(';')) {
                  const idx = part.indexOf('=');
                  if (idx === -1) continue;
                  const k = part.slice(0, idx).trim();
                  if (names.includes(k)) return decodeURIComponent(part.slice(idx + 1).trim());
                }
                return '';
              }

              function extractErrMsg(data, fallback) {
                if (typeof data?.error === 'string') return data.error;
                if (data?.error?.message) return data.error.message;
                if (data?.message) return data.message;
                return fallback;
              }

              document.getElementById('login-form').addEventListener('submit', async (e) => {
                e.preventDefault();
                const email = document.getElementById('login-email').value.trim();
                const password = document.getElementById('login-password').value;
                const remember_me = Boolean(document.getElementById('login-remember')?.checked);
                const csrf = getCsrfToken();

                const res = await fetch('/api/v1/auth/login', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                    ...(csrf ? { 'x-csrf-token': csrf } : {})
                  },
                  body: JSON.stringify({ email, password, remember_me })
                });

                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                  return window.ghostToast(extractErrMsg(data, 'Sign in failed'), true);
                }

                const rawNext = ${JSON.stringify(nextUrl)};
                const safeNext = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/studio';
                location.href = safeNext;
              });
            `
          }}
        />
      </div>
    </Layout>
  );
});
