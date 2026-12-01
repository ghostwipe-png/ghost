import type { MiddlewareHandler } from "hono";
import type { Env } from "../env.d";

export const securityHeadersMiddleware: MiddlewareHandler<{
  Bindings: Env;
}> = async (c, next) => {
  await next();
  const csp = [
    "default-src 'self'",
    "img-src 'self' data: https:",
    "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://unpkg.com https://challenges.cloudflare.com",
    "style-src 'self' 'unsafe-inline'",
    "connect-src 'self' data: https://challenges.cloudflare.com",
    "frame-src 'self' https://challenges.cloudflare.com",
    "frame-ancestors 'self'",
    "base-uri 'self'",
    "form-action 'self'"
  ].join("; ");

  c.header("Content-Security-Policy", csp);
  c.header("X-Content-Type-Options", "nosniff");
  c.header("X-Frame-Options", "SAMEORIGIN");
  c.header("Referrer-Policy", "strict-origin-when-cross-origin");
  c.header("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
};
