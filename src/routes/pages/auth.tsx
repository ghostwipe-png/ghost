import { Hono } from "hono";
import type { Env } from "../../env.d";
import type { AuthContext } from "../../middleware/auth";
import { Layout } from "../../ui/components/Layout";

export const authPageRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

const EXAMPLE_PASSWORD = "GhostDev#2026!";

const sharedAuthClientHelpers = `
  function getCsrfToken() {
    const names = ['__Host-ghost_csrf', 'ghost_csrf'];
    for (const name of names) {
      const escaped = name.replace(/[.*+?^$"{}()|[\\]\\\\]/g, '\\\\$&');
      const match = document.cookie.match(new RegExp('(?:^|; )' + escaped + '=([^;]*)'));
      if (match) return decodeURIComponent(match[1]);
    }
    return '';
  }

  function extractErrorMessage(data, fallback) {
    if (!data) return fallback;
    if (typeof data.error === 'string') return data.error;
    if (data.error && typeof data.error.message === 'string') return data.error.message;
    if (typeof data.message === 'string') return data.message;
    return fallback;
  }

  function getTurnstileToken(formEl) {
    const input = formEl.querySelector('input[name="cf-turnstile-response"]');
    if (input && input.value) return input.value;
    if (window.turnstile && typeof window.turnstile.getResponse === 'function') {
      return window.turnstile.getResponse() || undefined;
    }
    return undefined;
  }

  function resetTurnstile() {
    if (window.turnstile && typeof window.turnstile.reset === 'function') {
      window.turnstile.reset();
    }
  }

  function showOauthQueryToast() {
    const params = new URLSearchParams(window.location.search);
    const err = params.get('oauth_error') || params.get('error');
    if (err && typeof window.ghostToast === 'function') {
      window.ghostToast(err, true);
      params.delete('oauth_error');
      params.delete('error');
      const clean = params.toString();
      history.replaceState(null, '', window.location.pathname + (clean ? '?' + clean : ''));
    }
  }

  function bindPasswordToggles() {
    document.querySelectorAll('[data-password-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.getAttribute('data-password-toggle');
        const input = targetId ? document.getElementById(targetId) : null;
        if (!input) return;
        const nextType = input.type === 'password' ? 'text' : 'password';
        input.type = nextType;
        btn.textContent = nextType === 'password' ? 'Show' : 'Hide';
        btn.setAttribute('aria-pressed', String(nextType === 'text'));
      });
    });

    document.querySelectorAll('[data-fill-example-password]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.getAttribute('data-fill-example-password');
        const sample = btn.getAttribute('data-example-value') || '';
        const input = targetId ? document.getElementById(targetId) : null;
        if (!input || !sample) return;
        input.value = sample;
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
    });
  }
`;

function OAuthButtons({ nextPath }: { nextPath: string }) {
  const encodedNext = encodeURIComponent(nextPath);
  return (
    <div className="mt-6 space-y-2.5">
      <a
        href={`/api/v1/auth/google?next=${encodedNext}`}
        className="w-full py-2.5 px-4 rounded-xl text-sm font-medium bg-slate-950 border border-slate-700 text-white hover:border-slate-500 hover:bg-slate-800/80 flex items-center justify-center gap-2.5 transition"
      >
        <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#EA4335"
            d="M12 5c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 1.77 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.91 6.16-4.91Z"
          />
          <path
            fill="#4285F4"
            d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58l3.86 3c2.26-2.09 3.56-5.17 3.56-8.82Z"
          />
          <path
            fill="#FBBC05"
            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09L2.18 7.07C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84Z"
          />
          <path
            fill="#34A853"
            d="M12 23c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-2.86 0-5.29-1.93-6.16-4.53l-3.66 2.84C3.99 20.53 7.7 23 12 23Z"
          />
        </svg>
        <span>Continue with Google</span>
      </a>

      <a
        href={`/api/v1/auth/github?next=${encodedNext}`}
        className="w-full py-2.5 px-4 rounded-xl text-sm font-medium bg-slate-950 border border-slate-700 text-white hover:border-slate-500 hover:bg-slate-800/80 flex items-center justify-center gap-2.5 transition"
      >
        <svg className="w-4 h-4 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z"
          />
        </svg>
        <span>Continue with GitHub</span>
      </a>

      <div className="relative py-2">
        <div className="absolute inset-0 flex items-center" aria-hidden="true">
          <div className="w-full border-t border-slate-800" />
        </div>
        <div className="relative flex justify-center text-[11px] uppercase tracking-wider">
          <span className="bg-slate-900 px-2.5 text-slate-500">or with email</span>
        </div>
      </div>
    </div>
  );
}

authPageRoutes.get("/login", (c) => {
  const user = c.get("auth")?.user ?? null;
  const siteKey = c.env.TURNSTILE_SITE_KEY;
  const nextParam = c.req.query("next");
  const safeNext =
    nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/projects";

  return c.html(
    <Layout title="Log In — Ghost" user={user}>
      <div className="max-w-md mx-auto rounded-2xl bg-slate-900 border border-slate-800 p-7">
        <h1 className="text-2xl font-bold text-white">Welcome back</h1>
        <p className="text-sm text-slate-400 mt-1">Sign in to your Ghost account.</p>

        <OAuthButtons nextPath={safeNext} />

        <form id="login-form" className="mt-2 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Email</label>
            <input
              name="email"
              type="email"
              required
              autoComplete="email"
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
            />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="login-password" className="block text-xs font-medium text-slate-300">
                Password
              </label>
              <button
                type="button"
                data-password-toggle="login-password"
                aria-pressed="false"
                className="text-xs text-emerald-400 hover:text-emerald-300"
              >
                Show
              </button>
            </div>
            <input
              id="login-password"
              name="password"
              type="password"
              required
              autoComplete="current-password"
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              Passwords stay hidden by default; use Show to view what you type.
            </p>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-300">
            <input
              name="remember_me"
              type="checkbox"
              className="rounded bg-slate-950 border-slate-700"
            />
            Remember me for 30 days
          </label>
          {siteKey && <div className="cf-turnstile" data-sitekey={siteKey} />}
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl text-sm font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400"
          >
            Sign in
          </button>
        </form>
        <div className="mt-4 flex justify-between text-xs text-slate-400">
          <a href="/signup" className="hover:text-emerald-400">
            Create an account
          </a>
          <a href="/reset-password" className="hover:text-emerald-400">
            Forgot password?
          </a>
        </div>
        {siteKey && (
          <script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer />
        )}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              ${sharedAuthClientHelpers}
              bindPasswordToggles();
              showOauthQueryToast();
              document.getElementById('login-form').addEventListener('submit', async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const csrf = getCsrfToken();
                const turnstileToken = getTurnstileToken(e.target);
                const headers = {
                  'Content-Type': 'application/json',
                  'X-Requested-With': 'XMLHttpRequest'
                };
                if (csrf) headers['x-csrf-token'] = csrf;
                const res = await fetch('/api/v1/auth/login', {
                  method: 'POST',
                  headers,
                  body: JSON.stringify({
                    email: fd.get('email'),
                    password: fd.get('password'),
                    remember_me: fd.get('remember_me') === 'on',
                    ...(turnstileToken ? { turnstile_token: turnstileToken } : {})
                  })
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                  resetTurnstile();
                  return window.ghostToast(extractErrorMessage(data, 'Login failed'), true);
                }
                location.href = ${JSON.stringify(safeNext)};
              });
            `
          }}
        />
      </div>
    </Layout>
  );
});

authPageRoutes.get("/signup", (c) => {
  const user = c.get("auth")?.user ?? null;
  const siteKey = c.env.TURNSTILE_SITE_KEY;
  const nextParam = c.req.query("next");
  const safeNext =
    nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//")
      ? nextParam
      : "/studio/new";

  return c.html(
    <Layout title="Sign Up — Ghost" user={user}>
      <div className="max-w-md mx-auto rounded-2xl bg-slate-900 border border-slate-800 p-7">
        <h1 className="text-2xl font-bold text-white">Create your Ghost account</h1>
        <p className="text-sm text-slate-400 mt-1">
          Publish projects, write reviews, and get API keys.
        </p>

        <OAuthButtons nextPath={safeNext} />

        <form id="signup-form" className="mt-2 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Username</label>
            <input
              name="username"
              type="text"
              required
              pattern="[_a-zA-Z0-9\-]{3,24}"
              autoComplete="username"
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Display Name</label>
            <input
              name="display_name"
              type="text"
              required
              autoComplete="name"
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Email</label>
            <input
              name="email"
              type="email"
              required
              autoComplete="email"
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
            />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="signup-password" className="block text-xs font-medium text-slate-300">
                Password
              </label>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  data-fill-example-password="signup-password"
                  data-example-value={EXAMPLE_PASSWORD}
                  className="text-xs text-slate-400 hover:text-emerald-400"
                >
                  Use example
                </button>
                <button
                  type="button"
                  data-password-toggle="signup-password"
                  aria-pressed="false"
                  className="text-xs text-emerald-400 hover:text-emerald-300"
                >
                  Show
                </button>
              </div>
            </div>
            <input
              id="signup-password"
              name="password"
              type="password"
              required
              minLength={10}
              autoComplete="new-password"
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
            />
            <div className="mt-1.5 rounded-lg bg-slate-950/80 border border-slate-800 px-3 py-2 text-[11px] text-slate-400 space-y-0.5">
              <p>
                <span className="text-slate-300 font-medium">Rules:</span> At least 10 characters
                (hidden by default; click <span className="text-slate-200">Show</span> to reveal).
              </p>
              <p>
                <span className="text-slate-300 font-medium">Example:</span>{" "}
                <code className="text-emerald-400">{EXAMPLE_PASSWORD}</code>
              </p>
            </div>
          </div>
          {siteKey && <div className="cf-turnstile" data-sitekey={siteKey} />}
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl text-sm font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400"
          >
            Create account
          </button>
        </form>
        <div className="mt-4 text-center text-xs text-slate-400">
          Already have an account?{" "}
          <a href="/login" className="text-emerald-400 hover:text-emerald-300">
            Sign in
          </a>
        </div>
        {siteKey && (
          <script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer />
        )}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              ${sharedAuthClientHelpers}
              bindPasswordToggles();
              showOauthQueryToast();
              document.getElementById('signup-form').addEventListener('submit', async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const csrf = getCsrfToken();
                const turnstileToken = getTurnstileToken(e.target);
                const headers = {
                  'Content-Type': 'application/json',
                  'X-Requested-With': 'XMLHttpRequest'
                };
                if (csrf) headers['x-csrf-token'] = csrf;
                const res = await fetch('/api/v1/auth/signup', {
                  method: 'POST',
                  headers,
                  body: JSON.stringify({
                    username: fd.get('username'),
                    display_name: fd.get('display_name'),
                    email: fd.get('email'),
                    password: fd.get('password'),
                    ...(turnstileToken ? { turnstile_token: turnstileToken } : {})
                  })
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                  resetTurnstile();
                  return window.ghostToast(extractErrorMessage(data, 'Signup failed'), true);
                }
                location.href = ${JSON.stringify(safeNext)};
              });
            `
          }}
        />
      </div>
    </Layout>
  );
});

authPageRoutes.get("/reset-password", (c) => {
  const user = c.get("auth")?.user ?? null;
  const siteKey = c.env.TURNSTILE_SITE_KEY;

  return c.html(
    <Layout title="Reset Password — Ghost" user={user}>
      <div className="max-w-md mx-auto rounded-2xl bg-slate-900 border border-slate-800 p-7">
        <h1 className="text-2xl font-bold text-white">Reset Password</h1>
        <form id="reset-req-form" className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Account Email</label>
            <input
              name="email"
              type="email"
              required
              autoComplete="email"
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
            />
          </div>
          {siteKey && <div className="cf-turnstile" data-sitekey={siteKey} />}
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl text-sm font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400"
          >
            Send reset instructions
          </button>
        </form>
        {siteKey && (
          <script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer />
        )}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              ${sharedAuthClientHelpers}
              document.getElementById('reset-req-form').addEventListener('submit', async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const csrf = getCsrfToken();
                const turnstileToken = getTurnstileToken(e.target);
                const headers = {
                  'Content-Type': 'application/json',
                  'X-Requested-With': 'XMLHttpRequest'
                };
                if (csrf) headers['x-csrf-token'] = csrf;
                const res = await fetch('/api/v1/auth/reset/request', {
                  method: 'POST',
                  headers,
                  body: JSON.stringify({
                    email: fd.get('email'),
                    ...(turnstileToken ? { turnstile_token: turnstileToken } : {})
                  })
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) resetTurnstile();
                window.ghostToast(extractErrorMessage(data, 'Check your email'), !res.ok);
              });
            `
          }}
        />
      </div>
    </Layout>
  );
});
