import { Hono } from "hono";
import type { Env } from "../../../env.d";
import { getFeatureFlags } from "../../../config/feature-flags";
import { findProjectBySlug } from "../../../db/queries/projects";
import { getProjectHealthSummary } from "../../../db/queries/health-checks";
import { notFound } from "../../../lib/errors";

export const statusApiRoutes = new Hono<{ Bindings: Env }>();

statusApiRoutes.get("/:slug/status", async (c) => {
  if (!getFeatureFlags(c.env).statusDashboard) {
    throw notFound("Status dashboard feature disabled");
  }
  const project = await findProjectBySlug(c.env.DB, c.req.param("slug"));
  if (!project || project.visibility !== "public") {
    throw notFound("Project not found");
  }
  const summary = await getProjectHealthSummary(c.env.DB, project.id);
  return c.json(summary);
});
