import type { MiddlewareHandler } from "hono";
import type { Env } from "../env.d";
import { AppError } from "../lib/errors";
import { extractClientIp } from "../lib/ip";

export const turnstileMiddleware: MiddlewareHandler<{
  Bindings: Env;
}> = async (c, next) => {
  const secret = c.env.TURNSTILE_SECRET_KEY;
  if (!secret && c.env.ENVIRONMENT !== "production") {
    await next();
    return;
  }

  let token = c.req.header("cf-turnstile-response");
  if (!token) {
    try {
      const cloned = c.req.raw.clone();
      const json = (await cloned.json()) as { turnstile_token?: string };
      token = json.turnstile_token;
    } catch {
      // Non-JSON or body already read
    }
  }

  if (!secret || !token) {
    throw new AppError("TURNSTILE_FAILED", "Turnstile verification is required", 403);
  }

  const formData = new URLSearchParams();
  formData.set("secret", secret);
  formData.set("response", token);
  formData.set("remoteip", extractClientIp(c.req.raw.headers));

  const verifyRes = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body: formData
  });
  const outcome = (await verifyRes.json()) as { success?: boolean };
  if (!outcome.success) {
    throw new AppError("TURNSTILE_FAILED", "Turnstile challenge failed", 403);
  }

  await next();
};
