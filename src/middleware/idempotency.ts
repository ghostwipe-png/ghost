import type { MiddlewareHandler } from "hono";
import type { Env } from "../env.d";
import type { AuthContext } from "./auth";

const IDEMPOTENCY_TTL_SEC = 60 * 60 * 24; // 24 hours

export function idempotency(scope: string): MiddlewareHandler<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}> {
  return async (c, next) => {
    if (c.req.method !== "POST") {
      await next();
      return;
    }

    const rawKey = c.req.header("Idempotency-Key")?.trim();
    if (!rawKey) {
      await next();
      return;
    }

    // Keep keys bounded and safe for KV
    const safeKey = rawKey.slice(0, 128);
    const actor = c.get("auth")?.user.id ?? "anon";
    const kvKey = `idem:${scope}:${actor}:${safeKey}`;

    const cached = await c.env.KV.get<{
      status: number;
      body: unknown;
      headers: Record<string, string>;
    }>(kvKey, "json");

    if (cached) {
      for (const [k, v] of Object.entries(cached.headers ?? {})) {
        c.header(k, v);
      }
      c.header("X-Idempotency-Replayed", "true");
      return c.json(cached.body, cached.status as 200);
    }

    await next();

    // Only cache successful or client-deterministic JSON responses (2xx / 4xx)
    if (c.res.status >= 200 && c.res.status < 500) {
      const cloned = c.res.clone();
      const body = await cloned.json().catch(() => null);
      if (body !== null) {
        const reqId = c.res.headers.get("X-Request-Id");
        await c.env.KV.put(
          kvKey,
          JSON.stringify({
            status: c.res.status,
            body,
            headers: reqId ? { "X-Request-Id": reqId } : {}
          }),
          { expirationTtl: IDEMPOTENCY_TTL_SEC }
        );
      }
    }
  };
}
