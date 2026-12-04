import { Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { Env } from "../../../env.d";
import {
  getSessionCookieName,
  isSecureRequest,
  SESSION_TTL_DEFAULT_SEC,
  SESSION_TTL_REMEMBER_SEC
} from "../../../config/constants";
import { hashPassword, verifyPassword } from "../../../auth/password";
import { createSession, destroySession } from "../../../auth/session";
import { consumeEmailToken, issueEmailToken } from "../../../auth/tokens";
import {
  createUser,
  findUserByEmail,
  findUserById,
  findUserByUsername,
  markEmailVerified,
  toPublicUser,
  updatePasswordHash
} from "../../../db/queries/users";
import { revokeAllUserSessions } from "../../../db/queries/sessions";
import { randomUuid } from "../../../lib/crypto";
import { badRequest, conflict, unauthorized } from "../../../lib/errors";
import { hashClientIp } from "../../../lib/ip";
import { nowIso } from "../../../lib/time";
import {
  loginSchema,
  resetConfirmSchema,
  resetRequestSchema,
  signupSchema
} from "../../../lib/validators";
import { rateLimit } from "../../../middleware/rate-limit";
import { turnstileMiddleware } from "../../../middleware/turnstile";
import type { AuthContext } from "../../../middleware/auth";
import { dispatchTransactionalEmail } from "../../../services/email";

export const authRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

authRoutes.post(
  "/signup",
  rateLimit({ bucket: "auth-signup", limit: 10, windowSeconds: 900 }),
  turnstileMiddleware,
  async (c) => {
    const raw = await c.req.json().catch(() => null);
    const parsed = signupSchema.safeParse(raw);
    if (!parsed.success) {
      throw badRequest("Invalid signup data", parsed.error.flatten());
    }

    const existingEmail = await findUserByEmail(c.env.DB, parsed.data.email);
    if (existingEmail) throw conflict("Email already registered");

    const existingUsername = await findUserByUsername(c.env.DB, parsed.data.username);
    if (existingUsername) throw conflict("Username already taken");

    const userId = randomUuid();
    const now = nowIso();
    const passwordHash = await hashPassword(parsed.data.password);

    await createUser(c.env.DB, {
      id: userId,
      username: parsed.data.username,
      email: parsed.data.email,
      passwordHash,
      displayName: parsed.data.display_name,
      now
    });

    await c.env.DB.prepare(
      `UPDATE users SET auth_provider = 'password', updated_at = ? WHERE id = ?`
    )
      .bind(now, userId)
      .run()
      .catch(() => {});

    const verifyToken = await issueEmailToken(c.env.DB, { userId, type: "verify" });
    await dispatchTransactionalEmail(c.env, {
      kind: "verify",
      to: parsed.data.email,
      username: parsed.data.username,
      tokenOrIp: verifyToken.rawToken
    });

    const ipHash = await hashClientIp(c.req.raw.headers, c.env.IP_HASH_SALT);
    const sess = await createSession(c.env.DB, {
      userId,
      ipHash,
      userAgent: c.req.header("User-Agent") ?? "",
      rememberMe: false
    });

    const secure = isSecureRequest(c.req.url, c.env.ENVIRONMENT);
    const sessionCookieName = getSessionCookieName(c.req.url, c.env.ENVIRONMENT);

    setCookie(c, sessionCookieName, sess.sessionId, {
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
      secure,
      maxAge: SESSION_TTL_DEFAULT_SEC
    });

    const created = await findUserById(c.env.DB, userId);
    return c.json(
      {
        user: created ? toPublicUser(created) : null,
        verification_sent: true
      },
      201
    );
  }
);

authRoutes.post(
  "/login",
  rateLimit({ bucket: "auth-login-ip", limit: 5, windowSeconds: 900 }),
  turnstileMiddleware,
  async (c) => {
    const raw = await c.req.json().catch(() => null);
    const parsed = loginSchema.safeParse(raw);
    if (!parsed.success) {
      throw badRequest("Invalid login payload", parsed.error.flatten());
    }

    const emailBucketKey = `rl:auth-login-email:${parsed.data.email.toLowerCase()}`;
    const emailAttempts = Number((await c.env.KV.get(emailBucketKey)) ?? "0");
    if (emailAttempts >= 10) {
      throw badRequest("Too many login attempts for this account. Try again in 15 minutes.");
    }

    const user = await findUserByEmail(c.env.DB, parsed.data.email);
    const valid = user ? await verifyPassword(parsed.data.password, user.password_hash) : false;
    if (!user || !valid) {
      await c.env.KV.put(emailBucketKey, String(emailAttempts + 1), { expirationTtl: 900 });
      throw unauthorized("Invalid email or password");
    }

    if (user.banned_at) {
      throw unauthorized("Account is banned");
    }

    const now = nowIso();
    await c.env.DB.prepare(
      `UPDATE users SET auth_provider = 'password', updated_at = ? WHERE id = ?`
    )
      .bind(now, user.id)
      .run()
      .catch(() => {});

    const ipHash = await hashClientIp(c.req.raw.headers, c.env.IP_HASH_SALT);
    const sess = await createSession(c.env.DB, {
      userId: user.id,
      ipHash,
      userAgent: c.req.header("User-Agent") ?? "",
      rememberMe: parsed.data.remember_me
    });

    const secure = isSecureRequest(c.req.url, c.env.ENVIRONMENT);
    const sessionCookieName = getSessionCookieName(c.req.url, c.env.ENVIRONMENT);
    const maxAge = parsed.data.remember_me ? SESSION_TTL_REMEMBER_SEC : SESSION_TTL_DEFAULT_SEC;

    setCookie(c, sessionCookieName, sess.sessionId, {
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
      secure,
      maxAge
    });

    await dispatchTransactionalEmail(c.env, {
      kind: "security_alert",
      to: user.email,
      username: user.username,
      tokenOrIp: ipHash.slice(0, 12)
    });

    return c.json({ user: toPublicUser(user), expires_at: sess.expiresAt });
  }
);

authRoutes.post("/logout", async (c) => {
  const secure = isSecureRequest(c.req.url, c.env.ENVIRONMENT);
  const sessionCookieName = getSessionCookieName(c.req.url, c.env.ENVIRONMENT);
  const sid = getCookie(c, sessionCookieName) ?? getCookie(c, "ghost_session");
  if (sid) {
    await destroySession(c.env.DB, sid);
  }

  const cookieOpts = {
    path: "/",
    httpOnly: true,
    sameSite: "Lax" as const,
    secure
  };

  deleteCookie(c, sessionCookieName, cookieOpts);
  if (sessionCookieName !== "ghost_session") {
    deleteCookie(c, "ghost_session", { path: "/", httpOnly: true, sameSite: "Lax" as const });
  }

  c.header("Cache-Control", "no-store, no-cache, must-revalidate, private");
  return c.json({ ok: true });
});

authRoutes.get("/verify", async (c) => {
  const token = c.req.query("token") ?? "";
  if (!token) throw badRequest("Verification token is required");
  const consumed = await consumeEmailToken(c.env.DB, token, "verify");
  if (!consumed) throw badRequest("Invalid or expired verification token");
  await markEmailVerified(c.env.DB, consumed.userId, nowIso());
  return c.json({ verified: true });
});

authRoutes.post(
  "/reset/request",
  rateLimit({ bucket: "auth-reset", limit: 6, windowSeconds: 900 }),
  turnstileMiddleware,
  async (c) => {
    const raw = await c.req.json().catch(() => null);
    const parsed = resetRequestSchema.safeParse(raw);
    if (!parsed.success) {
      throw badRequest("Invalid email address", parsed.error.flatten());
    }

    const user = await findUserByEmail(c.env.DB, parsed.data.email);
    if (user) {
      const issued = await issueEmailToken(c.env.DB, { userId: user.id, type: "reset" });
      await dispatchTransactionalEmail(c.env, {
        kind: "reset",
        to: user.email,
        username: user.username,
        tokenOrIp: issued.rawToken
      });
    }

    return c.json({ ok: true, message: "If the email exists, a reset link has been sent." });
  }
);

authRoutes.post("/reset/confirm", async (c) => {
  const raw = await c.req.json().catch(() => null);
  const parsed = resetConfirmSchema.safeParse(raw);
  if (!parsed.success) {
    throw badRequest("Invalid reset payload", parsed.error.flatten());
  }

  const consumed = await consumeEmailToken(c.env.DB, parsed.data.token, "reset");
  if (!consumed) throw badRequest("Invalid or expired reset token");

  const now = nowIso();
  const passwordHash = await hashPassword(parsed.data.password);
  await updatePasswordHash(c.env.DB, consumed.userId, passwordHash, now);
  await revokeAllUserSessions(c.env.DB, consumed.userId, now);

  return c.json({ reset: true });
});
