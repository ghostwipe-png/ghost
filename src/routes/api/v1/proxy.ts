import { Hono } from "hono";
import type { Env } from "../../../env.d";
import { getFeatureFlags } from "../../../config/feature-flags";
import { findProjectBySlug } from "../../../db/queries/projects";
import { notFound } from "../../../lib/errors";
import { hashClientIp } from "../../../lib/ip";
import type { AuthContext } from "../../../middleware/auth";
import { executeProxiedEndpoint } from "../../../services/proxy-gateway";

export const proxyRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

proxyRoutes.get("/:slug/proxy/:endpointKey", async (c) => {
  const flags = getFeatureFlags(c.env);
  if (!flags.proxyGateway) {
    throw notFound("Proxy gateway disabled");
  }

  const project = await findProjectBySlug(c.env.DB, c.req.param("slug"));
  if (!project || project.visibility !== "public" || project.status !== "published") {
    throw notFound("Project not found");
  }

  const callerIpHash = await hashClientIp(c.req.raw.headers, c.env.IP_HASH_SALT);
  const callerUserId = c.get("auth")?.user.id ?? null;

  const result = await executeProxiedEndpoint(c.env.DB, c.env.USAGE_QUEUE, {
    projectId: project.id,
    projectOwnerId: project.owner_user_id,
    donationUrl: project.donation_url,
    endpointKey: c.req.param("endpointKey"),
    callerIpHash,
    callerUserId,
    autoTipDryRun: flags.autoTipDryRun
  });

  c.header("X-Ghost-Proxy-Latency-Ms", String(result.latencyMs));
  return c.body(result.bodyText, result.status as 200, {
    "Content-Type": result.contentType
  });
});
