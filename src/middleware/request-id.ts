import type { MiddlewareHandler } from "hono";
import type { Env } from "../env.d";
import { randomUuid } from "../lib/crypto";

export const requestIdMiddleware: MiddlewareHandler<{
  Bindings: Env;
  Variables: { requestId: string };
}> = async (c, next) => {
  const incoming = c.req.header("X-Request-Id");
  const requestId = incoming && incoming.length <= 128 ? incoming : randomUuid();
  c.set("requestId", requestId);
  c.header("X-Request-Id", requestId);
  await next();
};
