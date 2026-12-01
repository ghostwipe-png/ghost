import type { MiddlewareHandler } from "hono";
import { getCookie } from "hono/cookie";
import type { Env } from "../env.d";
import { getSessionCookieName } from "../config/constants";
import { validateSession } from "../auth/session";
import { verifyApiKey } from "../auth/api-keys";
import { forbidden, unauthorized } from "../lib/errors";
import type { ApiKeyScope, PublicUser, UserRole } from "../types/models";

export interface AuthContext {
  user: PublicUser & { email_verified_at: string | null };
  sessionId?: string;
  apiKeyScopes?: ApiKeyScope[];
}

export const optionalAuthMiddleware: MiddlewareHandler<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}> = async (c, next) => {
  const authHeader = c.req.header("Authorization");
  if (authHeader && authHeader.startsWith("Bearer ghost_pat_")) {
    const rawKey = authHeader.slice("Bearer ".length).trim();
    const apiAuth = await verifyApiKey(c.env.DB, rawKey);
    if (apiAuth) {
      c.set("auth", {
        user: apiAuth.user,
        apiKeyScopes: apiAuth.scopes
      });
    }
  } else {
    const sessionCookieName = getSessionCookieName(c.req.url, c.env.ENVIRONMENT);
    const sid = getCookie(c, sessionCookieName);
    if (sid) {
      const sess = await validateSession(c.env.DB, sid);
      if (sess) {
        c.set("auth", {
          user: sess.user,
          sessionId: sess.sessionId
        });
      }
    }
  }
  await next();
};

export const requireAuth: MiddlewareHandler<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}> = async (c, next) => {
  const auth = c.get("auth");
  if (!auth) {
    throw unauthorized();
  }
  await next();
};

export function requireRole(...allowedRoles: UserRole[]): MiddlewareHandler<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}> {
  return async (c, next) => {
    const auth = c.get("auth");
    if (!auth) throw unauthorized();
    if (!allowedRoles.includes(auth.user.role)) {
      throw forbidden("Required role missing");
    }
    await next();
  };
}

export function requireScope(scope: ApiKeyScope): MiddlewareHandler<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}> {
  return async (c, next) => {
    const auth = c.get("auth");
    if (!auth) throw unauthorized();
    if (auth.apiKeyScopes && !auth.apiKeyScopes.includes(scope)) {
      throw forbidden(`API key lacks required scope: ${scope}`);
    }
    await next();
  };
}
