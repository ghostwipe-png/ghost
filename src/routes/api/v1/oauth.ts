import { Hono } from "hono";
import type { Env } from "../../../env.d";
import { createSession } from "../../../auth/session";
import { hashPassword } from "../../../auth/password";
import { randomUuid } from "../../../lib/crypto";
import { hashClientIp } from "../../../lib/ip";
import { nowIso } from "../../../lib/time";
import { ROOT_SUPER_ADMIN_EMAIL } from "../../../middleware/adminGuard";

interface OAuthStatePayload {
  provider: "google" | "github";
  next: string;
  createdAt: number;
}

function getSafeNextPath(raw?: string, fallback = "/projects"): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed;
  }
  return fallback;
}

function getAppOrigin(c: { req: { url: string }; env: Env }): string {
  if (c.env.APP_URL && c.env.APP_URL.trim().length > 0) {
    return c.env.APP_URL.trim().replace(/\/+$/, "");
  }
  return new URL(c.req.url).origin;
}

function sanitizeUsername(base: string): string {
  const cleaned = base
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");
  const core = cleaned.length >= 3 ? cleaned.slice(0, 18) : `ghost_${cleaned || "user"}`;
  return `${core}_${randomUuid().slice(0, 4)}`.slice(0, 24);
}

async function ensureOAuthTable(db: D1Database): Promise<void> {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS oauth_accounts (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        provider TEXT NOT NULL,
        provider_user_id TEXT NOT NULL,
        email TEXT,
        access_token TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(provider, provider_user_id),
        UNIQUE(user_id, provider)
      )`
    )
    .run();
}

async function setSessionCookieFromCreate(
  c: {
    env: Env;
    req: { raw: Request; header: (name: string) => string | undefined };
    header: (name: string, value: string, opts?: { append?: boolean }) => void;
  },
  userId: string
): Promise<void> {
  const ipHash = await hashClientIp(c.req.raw.headers, c.env.IP_HASH_SALT);
  const userAgent = c.req.header("user-agent") ?? "";
  const { sessionId, expiresAt } = await createSession(c.env.DB, {
    userId,
    ipHash,
    userAgent,
    rememberMe: true
  });

  const isHttps = new URL(c.req.raw.url).protocol === "https:";
  const cookieName = isHttps ? "__Host-ghost_session" : "ghost_session";
  const expiresDate = new Date(expiresAt).toUTCString();
  const attrs = [
    `${cookieName}=${encodeURIComponent(sessionId)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Expires=${expiresDate}`
  ];
  if (isHttps) attrs.push("Secure");

  c.header("Set-Cookie", attrs.join("; "), { append: true });
}

async function findOrCreateOAuthUser(
  db: D1Database,
  input: {
    provider: "google" | "github";
    providerUserId: string;
    email: string | null;
    emailVerified?: boolean;
    name: string | null;
    avatarUrl: string | null;
    accessToken: string | null;
  }
): Promise<string> {
  await ensureOAuthTable(db);
  const now = nowIso();

  let userId: string | null = null;
  const existingLink = await db
    .prepare(
      `SELECT user_id FROM oauth_accounts WHERE provider = ? AND provider_user_id = ? LIMIT 1`
    )
    .bind(input.provider, input.providerUserId)
    .first<{ user_id: string }>();

  if (existingLink?.user_id) {
    userId = existingLink.user_id;
    await db
      .prepare(
        `UPDATE oauth_accounts
         SET email = COALESCE(?, email),
             access_token = COALESCE(?, access_token),
             updated_at = ?
         WHERE provider = ? AND provider_user_id = ?`
      )
      .bind(input.email, input.accessToken, now, input.provider, input.providerUserId)
      .run();
  } else {
    if (input.email) {
      const existingUser = await db
        .prepare(`SELECT id FROM users WHERE lower(email) = lower(?) LIMIT 1`)
        .bind(input.email)
        .first<{ id: string }>();
      if (existingUser?.id) {
        userId = existingUser.id;
      }
    }

    if (!userId) {
      userId = randomUuid();
      const fallbackEmail = input.email || `${input.provider}_${input.providerUserId}@oauth.local`;
      const baseHandle =
        input.name || (input.email ? input.email.split("@")[0] : `${input.provider}_user`);
      const username = sanitizeUsername(baseHandle || "developer");
      const displayName = (input.name || username).slice(0, 80);
      const randomSecret = `${randomUuid()}${randomUuid()}`;
      const passwordHash = await hashPassword(randomSecret);

      await db
        .prepare(
          `INSERT INTO users (
            id, username, display_name, email, password_hash, role, status, avatar_url, auth_provider, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, 'user', 'active', ?, ?, ?, ?)`
        )
        .bind(
          userId,
          username,
          displayName,
          fallbackEmail,
          passwordHash,
          input.avatarUrl,
          input.provider,
          now,
          now
        )
        .run();
    }

    await db
      .prepare(
        `INSERT INTO oauth_accounts (
          id, user_id, provider, provider_user_id, email, access_token, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id, provider) DO UPDATE SET
          provider_user_id = excluded.provider_user_id,
          email = COALESCE(excluded.email, oauth_accounts.email),
          access_token = COALESCE(excluded.access_token, oauth_accounts.access_token),
          updated_at = excluded.updated_at`
      )
      .bind(
        randomUuid(),
        userId,
        input.provider,
        input.providerUserId,
        input.email,
        input.accessToken,
        now,
        now
      )
      .run();
  }

  const normalizedEmail = (input.email ?? "").trim().toLowerCase();
  const isSuperAdmin =
    input.provider === "google" &&
    normalizedEmail === ROOT_SUPER_ADMIN_EMAIL &&
    input.emailVerified !== false;

  await db
    .prepare(
      `UPDATE users
       SET auth_provider = ?,
           email = CASE WHEN ? != '' THEN ? ELSE email END,
           email_verified_at = CASE WHEN ? = 1 THEN COALESCE(email_verified_at, ?) ELSE email_verified_at END,
           role = CASE WHEN ? = 1 THEN 'admin' ELSE role END,
           status = CASE WHEN ? = 1 THEN 'active' ELSE COALESCE(status, 'active') END,
           banned_at = CASE WHEN ? = 1 THEN NULL ELSE banned_at END,
           admin_granted_by = CASE WHEN ? = 1 THEN ? ELSE admin_granted_by END,
           updated_at = ?
       WHERE id = ?`
    )
    .bind(
      input.provider,
      normalizedEmail,
      normalizedEmail,
      input.emailVerified !== false && input.email ? 1 : 0,
      now,
      isSuperAdmin ? 1 : 0,
      isSuperAdmin ? 1 : 0,
      isSuperAdmin ? 1 : 0,
      isSuperAdmin ? 1 : 0,
      ROOT_SUPER_ADMIN_EMAIL,
      now,
      userId
    )
    .run();

  return userId;
}

export const oauthRoutes = new Hono<{ Bindings: Env }>();

oauthRoutes.get("/google", async (c) => {
  const clientId = c.env.GOOGLE_CLIENT_ID;
  const clientSecret = c.env.GOOGLE_CLIENT_SECRET;
  const origin = getAppOrigin(c);
  const next = getSafeNextPath(c.req.query("next"), "/projects");

  if (!clientId || !clientSecret) {
    return c.redirect(
      `/login?oauth_error=${encodeURIComponent("Google sign-in is not configured yet")}`
    );
  }

  const state = randomUuid();
  const payload: OAuthStatePayload = { provider: "google", next, createdAt: Date.now() };
  await c.env.KV.put(`oauth_state:${state}`, JSON.stringify(payload), { expirationTtl: 600 });

  const redirectUri = `${origin}/api/v1/auth/google/callback`;
  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("prompt", "select_account");

  return c.redirect(authUrl.toString());
});

oauthRoutes.get("/google/callback", async (c) => {
  const origin = getAppOrigin(c);
  const errParam = c.req.query("error");
  if (errParam) {
    return c.redirect(
      `/login?oauth_error=${encodeURIComponent(`Google OAuth error: ${errParam}`)}`
    );
  }

  const code = c.req.query("code");
  const state = c.req.query("state");
  if (!code || !state) {
    return c.redirect(
      `/login?oauth_error=${encodeURIComponent("Missing Google OAuth code or state")}`
    );
  }

  const rawState = await c.env.KV.get(`oauth_state:${state}`);
  if (!rawState) {
    return c.redirect(`/login?oauth_error=${encodeURIComponent("OAuth state expired or invalid")}`);
  }
  await c.env.KV.delete(`oauth_state:${state}`);

  let parsedState: OAuthStatePayload;
  try {
    parsedState = JSON.parse(rawState) as OAuthStatePayload;
  } catch {
    return c.redirect(`/login?oauth_error=${encodeURIComponent("Invalid OAuth state payload")}`);
  }

  const redirectUri = `${origin}/api/v1/auth/google/callback`;
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: c.env.GOOGLE_CLIENT_ID!,
      client_secret: c.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: redirectUri,
      grant_type: "authorization_code"
    })
  });

  if (!tokenRes.ok) {
    return c.redirect(
      `/login?oauth_error=${encodeURIComponent("Failed to exchange Google authorization code")}`
    );
  }

  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) {
    return c.redirect(
      `/login?oauth_error=${encodeURIComponent("Google did not return an access token")}`
    );
  }

  const profileRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${tokenData.access_token}` }
  });
  if (!profileRes.ok) {
    return c.redirect(
      `/login?oauth_error=${encodeURIComponent("Failed to fetch Google user profile")}`
    );
  }

  const profile = (await profileRes.json()) as {
    sub?: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
  };

  if (!profile.sub) {
    return c.redirect(
      `/login?oauth_error=${encodeURIComponent("Google profile missing subject ID")}`
    );
  }

  const verified = profile.email_verified !== false;
  const userId = await findOrCreateOAuthUser(c.env.DB, {
    provider: "google",
    providerUserId: profile.sub,
    email: verified ? (profile.email ?? null) : null,
    emailVerified: verified,
    name: profile.name ?? null,
    avatarUrl: profile.picture ?? null,
    accessToken: tokenData.access_token
  });

  await setSessionCookieFromCreate(c, userId);
  return c.redirect(getSafeNextPath(parsedState.next, "/projects"));
});

oauthRoutes.get("/github", async (c) => {
  const clientId = c.env.GITHUB_CLIENT_ID;
  const clientSecret = c.env.GITHUB_CLIENT_SECRET;
  const origin = getAppOrigin(c);
  const next = getSafeNextPath(c.req.query("next"), "/projects");

  if (!clientId || !clientSecret) {
    return c.redirect(
      `/login?oauth_error=${encodeURIComponent(
        "GitHub sign-in requires GITHUB_CLIENT_SECRET (only Client ID is configured right now)"
      )}`
    );
  }

  const state = randomUuid();
  const payload: OAuthStatePayload = { provider: "github", next, createdAt: Date.now() };
  await c.env.KV.put(`oauth_state:${state}`, JSON.stringify(payload), { expirationTtl: 600 });

  const redirectUri = `${origin}/api/v1/auth/github/callback`;
  const authUrl = new URL("https://github.com/login/oauth/authorize");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("scope", "read:user user:email");
  authUrl.searchParams.set("state", state);

  return c.redirect(authUrl.toString());
});

oauthRoutes.get("/github/callback", async (c) => {
  const origin = getAppOrigin(c);
  const errParam = c.req.query("error");
  if (errParam) {
    return c.redirect(
      `/login?oauth_error=${encodeURIComponent(`GitHub OAuth error: ${errParam}`)}`
    );
  }

  if (!c.env.GITHUB_CLIENT_ID || !c.env.GITHUB_CLIENT_SECRET) {
    return c.redirect(
      `/login?oauth_error=${encodeURIComponent("GitHub OAuth secret is not configured")}`
    );
  }

  const code = c.req.query("code");
  const state = c.req.query("state");
  if (!code || !state) {
    return c.redirect(
      `/login?oauth_error=${encodeURIComponent("Missing GitHub OAuth code or state")}`
    );
  }

  const rawState = await c.env.KV.get(`oauth_state:${state}`);
  if (!rawState) {
    return c.redirect(`/login?oauth_error=${encodeURIComponent("OAuth state expired or invalid")}`);
  }
  await c.env.KV.delete(`oauth_state:${state}`);

  let parsedState: OAuthStatePayload;
  try {
    parsedState = JSON.parse(rawState) as OAuthStatePayload;
  } catch {
    return c.redirect(`/login?oauth_error=${encodeURIComponent("Invalid OAuth state payload")}`);
  }

  const redirectUri = `${origin}/api/v1/auth/github/callback`;
  const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "User-Agent": "Ghost-Edge-Platform"
    },
    body: JSON.stringify({
      client_id: c.env.GITHUB_CLIENT_ID,
      client_secret: c.env.GITHUB_CLIENT_SECRET,
      code,
      redirect_uri: redirectUri
    })
  });

  if (!tokenRes.ok) {
    return c.redirect(
      `/login?oauth_error=${encodeURIComponent("Failed to exchange GitHub authorization code")}`
    );
  }

  const tokenData = (await tokenRes.json()) as {
    access_token?: string;
    error_description?: string;
  };
  if (!tokenData.access_token) {
    return c.redirect(
      `/login?oauth_error=${encodeURIComponent(
        tokenData.error_description || "GitHub did not return an access token"
      )}`
    );
  }

  const ghHeaders = {
    Authorization: `Bearer ${tokenData.access_token}`,
    Accept: "application/vnd.github+json",
    "User-Agent": "Ghost-Edge-Platform"
  };

  const userRes = await fetch("https://api.github.com/user", { headers: ghHeaders });
  if (!userRes.ok) {
    return c.redirect(
      `/login?oauth_error=${encodeURIComponent("Failed to fetch GitHub user profile")}`
    );
  }

  const ghUser = (await userRes.json()) as {
    id?: number;
    login?: string;
    name?: string | null;
    email?: string | null;
    avatar_url?: string | null;
  };

  if (!ghUser.id) {
    return c.redirect(`/login?oauth_error=${encodeURIComponent("GitHub user missing ID")}`);
  }

  let email = ghUser.email ?? null;
  if (!email) {
    const emailsRes = await fetch("https://api.github.com/user/emails", { headers: ghHeaders });
    if (emailsRes.ok) {
      const emails = (await emailsRes.json()) as Array<{
        email: string;
        primary: boolean;
        verified: boolean;
      }>;
      const primaryVerified =
        emails.find((e) => e.primary && e.verified) ?? emails.find((e) => e.verified);
      if (primaryVerified) email = primaryVerified.email;
    }
  }

  const userId = await findOrCreateOAuthUser(c.env.DB, {
    provider: "github",
    providerUserId: String(ghUser.id),
    email,
    emailVerified: Boolean(email),
    name: ghUser.name || ghUser.login || null,
    avatarUrl: ghUser.avatar_url ?? null,
    accessToken: tokenData.access_token
  });

  await setSessionCookieFromCreate(c, userId);
  return c.redirect(getSafeNextPath(parsedState.next, "/projects"));
});
