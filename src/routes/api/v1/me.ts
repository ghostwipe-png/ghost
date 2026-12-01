import { Hono } from "hono";
import type { Env } from "../../../env.d";
import { listProjectsByOwner } from "../../../db/queries/projects";
import { requireAuth, requireScope, type AuthContext } from "../../../middleware/auth";
import { serializeProjectDto } from "./projects";

export const meRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

meRoutes.get("/projects", requireAuth, requireScope("projects:read"), async (c) => {
  const auth = c.get("auth")!;
  const projects = await listProjectsByOwner(c.env.DB, auth.user.id, true);
  return c.json({ items: projects.map(serializeProjectDto) });
});
