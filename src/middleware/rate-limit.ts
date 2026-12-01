import type { MiddlewareHandler } from "hono";
import type { Env } from "../env.d";
import { rateLimited } from "../lib/errors";
import { hashClientIp } from "../lib/ip";

export function rateLimit(opts: {
  bucket: string;
  limit: number;
  windowSeconds: number;
}): MiddlewareHandler<{
  Bindings: Env;
}> {
  return async (c, next) => {
    const ipHash = await hashClientIp(c.req.raw.headers, c.env.IP_HASH_SALT);
    const windowId = Math.floor(Date.now() / 1000 / opts.windowSeconds);
    const key = `rl:${opts.bucket}:${ipHash}:${windowId}`;

    const raw = await c.env.KV.get(key);
    const count = raw ? Number(raw) : 0;
    if (count >= opts.limit) {
      c.header("Retry-After", String(opts.windowSeconds));
      throw rateLimited("Rate limit exceeded. Please try again later.");
    }

    await c.env.KV.put(key, String(count + 1), {
      expirationTtl: opts.windowSeconds + 15
    });
    await next();
  };
}
