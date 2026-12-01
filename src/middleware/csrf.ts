import type { MiddlewareHandler } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import type { Env } from "../env.d";
import { CSRF_HEADER_NAME, getCsrfCookieName, isSecureRequest } from "../config/constants";
import { constantTimeEqual, randomBytesBase64Url } from "../lib/crypto";
import { forbidden } from "../lib/errors";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export const csrfMiddleware: MiddlewareHandler<{
  Bindings: Env;
}> = async (c, next) => {
  const secure = isSecureRequest(c.req.url, c.env.ENVIRONMENT);
  const csrfCookieName = getCsrfCookieName(c.req.url, c.env.ENVIRONMENT);

  let token = getCookie(c, csrfCookieName);
  if (!token) {
    token = randomBytesBase64Url(24);
    setCookie(c, csrfCookieName, token, {
      path: "/",
      httpOnly: false,
      sameSite: "Lax",
      secure,
      maxAge: 60 * 60 * 24 * 7
    });
  }

  if (!SAFE_METHODS.has(c.req.method.toUpperCase())) {
    const authHeader = c.req.header("Authorization");
    const isBearerApiKey = Boolean(authHeader && authHeader.startsWith("Bearer ghost_pat_"));
    if (!isBearerApiKey) {
      const headerToken = c.req.header(CSRF_HEADER_NAME) ?? "";
      if (!token || !headerToken || !constantTimeEqual(token, headerToken)) {
        throw forbidden("Invalid or missing CSRF token");
      }
    }
  }

  await next();
};
