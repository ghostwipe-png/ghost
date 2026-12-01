import { Hono } from "hono";
import type { Env } from "../../env.d";
import type { AuthContext } from "../../middleware/auth";
import { Layout } from "../../ui/components/Layout";

export const authSignupPageRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

authSignupPageRoutes.get("/signup", async (c) => {
  const existingUser = c.get("auth")?.user;
  if (existingUser) {
    return c.redirect("/studio");
  }

  return c.html(
    <Layout title="Create Account — Ghost">
      <div className="max-w-md mx-auto py-8">
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-5">
          <div>
            <h1 className="text-2xl font-bold text-white">Create Account</h1>
            <p className="text-sm text-slate-400 mt-1">
              Join Ghost to publish builds, connect GitHub repos, and interact with projects.
            </p>
          </div>

          <form id="signup-form" className="space-y-4">
            <div>
              <label
                htmlFor="signup-username"
                className="block text-xs font-medium text-slate-300 mb-1"
              >
                Username
              </label>
              <input
                id="signup-username"
                name="username"
                type="text"
                required
                pattern="[a-zA-Z0-9_-]{2,32}"
                autocomplete="username"
                placeholder="your_username"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label
                htmlFor="signup-display-name"
                className="block text-xs font-medium text-slate-300 mb-1"
              >
                Display Name
              </label>
              <input
                id="signup-display-name"
                name="display_name"
                type="text"
                autocomplete="name"
                placeholder="Your Name"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label
                htmlFor="signup-email"
                className="block text-xs font-medium text-slate-300 mb-1"
              >
                Email
              </label>
              <input
                id="signup-email"
                name="email"
                type="email"
                required
                autocomplete="email"
                placeholder="you@example.com"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label
                htmlFor="signup-password"
                className="block text-xs font-medium text-slate-300 mb-1"
              >
                Password
              </label>
              <input
                id="signup-password"
                name="password"
                type="password"
                required
                minLength={8}
                autocomplete="new-password"
                placeholder="At least 8 characters"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl text-sm font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400"
            >
              Create Account
            </button>
          </form>

          <div className="pt-3 border-t border-slate-800 text-xs text-slate-400 flex items-center justify-between">
            <span>Already have an account?</span>
            <a href="/login" className="text-emerald-400 font-medium hover:underline">
              Sign in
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

              document.getElementById('signup-form').addEventListener('submit', async (e) => {
                e.preventDefault();
                const username = document.getElementById('signup-username').value.trim();
                const displayName = document.getElementById('signup-display-name').value.trim();
                const email = document.getElementById('signup-email').value.trim();
                const password = document.getElementById('signup-password').value;
                const csrf = getCsrfToken();

                const res = await fetch('/api/v1/auth/signup', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                    ...(csrf ? { 'x-csrf-token': csrf } : {})
                  },
                  body: JSON.stringify({
                    username,
                    display_name: displayName || username,
                    email,
                    password
                  })
                });

                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                  return window.ghostToast(extractErrMsg(data, 'Registration failed'), true);
                }

                location.href = '/studio';
              });
            `
          }}
        />
      </div>
    </Layout>
  );
});
