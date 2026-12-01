import { Hono } from "hono";
import type { Env } from "../../env.d";
import { getUnreadNotificationCount } from "../../db/queries/notifications";
import { requireAuth, type AuthContext } from "../../middleware/auth";
import { Layout } from "../../ui/components/Layout";

export const onboardingPageRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

onboardingPageRoutes.get("/onboarding", requireAuth, async (c) => {
  const user = c.get("auth")!.user;
  const unread = await getUnreadNotificationCount(c.env.DB, user.id);

  return c.html(
    <Layout title="Onboarding — Ghost" user={user} unreadNotifications={unread}>
      <div className="max-w-2xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Complete Your Profile</h1>
          <p className="text-sm text-slate-400">
            Set your display name and bio before publishing projects.
          </p>
        </div>

        <form
          id="onboarding-form"
          className="rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-4"
        >
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Display Name</label>
            <input
              id="ob-name"
              value={user.display_name || user.username}
              required
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Bio</label>
            <textarea
              id="ob-bio"
              rows={4}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
            >
              {user.bio || ""}
            </textarea>
          </div>
          <button
            type="submit"
            className="px-6 py-2.5 rounded-xl text-sm font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400"
          >
            Continue to Studio
          </button>
        </form>

        <script
          dangerouslySetInnerHTML={{
            __html: `
              function getCsrfToken() {
                for (const part of document.cookie.split(';')) {
                  const idx = part.indexOf('=');
                  if (idx === -1) continue;
                  const k = part.slice(0, idx).trim();
                  if (k === '__Host-ghost_csrf' || k === 'ghost_csrf') {
                    return decodeURIComponent(part.slice(idx + 1).trim());
                  }
                }
                return '';
              }

              document.getElementById('onboarding-form').addEventListener('submit', async (e) => {
                e.preventDefault();
                const csrf = getCsrfToken();
                const res = await fetch('/api/v1/users/me', {
                  method: 'PATCH',
                  headers: {
                    'Content-Type': 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                    ...(csrf ? { 'x-csrf-token': csrf } : {})
                  },
                  body: JSON.stringify({
                    display_name: document.getElementById('ob-name').value.trim().slice(0, 80),
                    bio: document.getElementById('ob-bio').value.trim().slice(0, 500)
                  })
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) return window.ghostToast(data?.error?.message || 'Could not save profile', true);
                location.href = '/studio/new';
              });
            `
          }}
        />
      </div>
    </Layout>
  );
});
