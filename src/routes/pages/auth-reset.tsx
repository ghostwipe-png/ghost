import { Hono } from "hono";
import type { Env } from "../../env.d";
import type { AuthContext } from "../../middleware/auth";
import { Layout } from "../../ui/components/Layout";

export const authResetPageRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

authResetPageRoutes.get("/reset-password", async (c) => {
  const user = c.get("auth")?.user;
  const presetToken = c.req.query("token") || "";

  return c.html(
    <Layout title="Reset Password — Ghost" user={user}>
      <div className="max-w-md mx-auto py-8 space-y-6">
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-5">
          <div>
            <h1 className="text-2xl font-bold text-white">Request Password Reset</h1>
            <p className="text-sm text-slate-400 mt-1">
              Enter your account email to request a reset token.
            </p>
          </div>

          <form id="request-reset-form" className="space-y-4">
            <div>
              <label
                htmlFor="reset-email"
                className="block text-xs font-medium text-slate-300 mb-1"
              >
                Email Address
              </label>
              <input
                id="reset-email"
                name="email"
                type="email"
                required
                autocomplete="email"
                placeholder="you@example.com"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl text-sm font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400"
            >
              Send Reset Request
            </button>
          </form>

          <div id="reset-status" className="text-xs text-emerald-400 hidden" />
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-5">
          <div>
            <h2 className="text-lg font-bold text-white">Set New Password</h2>
            <p className="text-sm text-slate-400 mt-1">
              Already have a reset token? Apply your new password below.
            </p>
          </div>

          <form id="confirm-reset-form" className="space-y-4">
            <div>
              <label
                htmlFor="reset-token"
                className="block text-xs font-medium text-slate-300 mb-1"
              >
                Reset Token
              </label>
              <input
                id="reset-token"
                name="token"
                type="text"
                required
                value={presetToken}
                placeholder="Paste reset token"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm font-mono text-white"
              />
            </div>

            <div>
              <label
                htmlFor="reset-new-password"
                className="block text-xs font-medium text-slate-300 mb-1"
              >
                New Password
              </label>
              <input
                id="reset-new-password"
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
              className="w-full py-2.5 rounded-xl text-sm font-semibold bg-slate-800 text-white hover:bg-slate-700"
            >
              Update Password
            </button>
          </form>

          <div className="pt-3 border-t border-slate-800 text-xs text-slate-400 flex items-center justify-between">
            <span>Remembered your password?</span>
            <a href="/login" className="text-emerald-400 font-medium hover:underline">
              Back to sign in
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

              document.getElementById('request-reset-form').addEventListener('submit', async (e) => {
                e.preventDefault();
                const email = document.getElementById('reset-email').value.trim();
                const csrf = getCsrfToken();

                const res = await fetch('/api/v1/auth/reset/request', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                    ...(csrf ? { 'x-csrf-token': csrf } : {})
                  },
                  body: JSON.stringify({ email })
                });

                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                  return window.ghostToast(extractErrMsg(data, 'Could not request reset'), true);
                }

                const statusEl = document.getElementById('reset-status');
                if (statusEl) {
                  statusEl.textContent = data.message || 'If the email exists, a reset link has been sent.';
                  statusEl.classList.remove('hidden');
                }
                window.ghostToast('Password reset request processed', false);
              });

              document.getElementById('confirm-reset-form').addEventListener('submit', async (e) => {
                e.preventDefault();
                const token = document.getElementById('reset-token').value.trim();
                const password = document.getElementById('reset-new-password').value;
                const csrf = getCsrfToken();

                const res = await fetch('/api/v1/auth/reset/confirm', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                    ...(csrf ? { 'x-csrf-token': csrf } : {})
                  },
                  body: JSON.stringify({ token, password })
                });

                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                  return window.ghostToast(extractErrMsg(data, 'Password reset failed'), true);
                }

                window.ghostToast('Password updated. Redirecting to sign in...', false);
                setTimeout(() => { location.href = '/login'; }, 600);
              });
            `
          }}
        />
      </div>
    </Layout>
  );
});
