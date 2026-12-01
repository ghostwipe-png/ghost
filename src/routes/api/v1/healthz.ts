import { Hono } from "hono";
import type { Env } from "../../../env.d";

export const healthzRoutes = new Hono<{ Bindings: Env }>();

healthzRoutes.get("/", (c) => {
  return c.json({
    status: "ok",
    version: "1.0.0",
    environment: c.env.ENVIRONMENT
  });
});
