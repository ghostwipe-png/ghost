import { Hono } from "hono";
import type { Env } from "../env.d";
import { listPublicProjects } from "../db/queries/projects";

export const llmsRoutes = new Hono<{ Bindings: Env }>();

function baseUrl(appUrl: string | undefined, requestUrl: string): string {
  const raw = appUrl && appUrl.trim().length > 0 ? appUrl.trim() : new URL(requestUrl).origin;
  return raw.replace(/\/+$/, "");
}

llmsRoutes.get("/llms.txt", async (c) => {
  const origin = baseUrl(c.env.APP_URL, c.req.url);
  const featured = await listPublicProjects(c.env.DB, {
    sort: "trending",
    limit: 25
  });

  const projectLines = featured.map(
    (p) =>
      `- [${p.title}](${origin}/projects/${p.slug}) (@${p.owner_username}, ${p.category}, v${p.version}): ${p.tagline}`
  );

  const content = [
    "# Ghost Platform",
    "",
    "> Edge-native developer showcase, open-source registry, and REST API built on Cloudflare Workers, D1, and Hono.",
    "",
    "## Core Endpoints",
    `- Home & Explore: ${origin}/`,
    `- OpenAPI 3.1 Specification: ${origin}/api/v1/openapi.json`,
    `- Public Projects API: ${origin}/api/v1/projects`,
    `- System Health & Status: ${origin}/status`,
    `- Full Agent Index: ${origin}/llms-full.txt`,
    `- XML Sitemap: ${origin}/sitemap.xml`,
    "",
    "## Trending Projects",
    ...(projectLines.length > 0 ? projectLines : ["- No public projects indexed yet."]),
    "",
    "## Contact & Support",
    "- Email: adipotech@gmail.com",
    "- Phone: +254112696334, +254116542282"
  ].join("\n");

  return c.text(content, 200, {
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "public, max-age=300, stale-while-revalidate=600"
  });
});

llmsRoutes.get("/llms-full.txt", async (c) => {
  const origin = baseUrl(c.env.APP_URL, c.req.url);
  const projects = await listPublicProjects(c.env.DB, {
    sort: "newest",
    limit: 50
  });

  const sections = projects.map((p) => {
    const badgeRating = `${origin}/badge/${p.slug}/rating.svg`;
    const badgeViews = `${origin}/badge/${p.slug}/views.svg`;
    const repoLine = p.repo_url ? `- Repository: ${p.repo_url}` : null;
    const demoLine = p.demo_url ? `- Demo: ${p.demo_url}` : null;

    return [
      `### ${p.title} (${p.slug})`,
      `- URL: ${origin}/projects/${p.slug}`,
      `- Author: @${p.owner_username} (${p.owner_display_name})`,
      `- Category: ${p.category} | Version: v${p.version}`,
      `- Tagline: ${p.tagline}`,
      `- Metrics: ${p.view_count} views, ${p.like_count} likes, ${p.review_count} reviews (${Number(p.avg_overall ?? 0).toFixed(1)}/5)`,
      repoLine,
      demoLine,
      `- Rating Badge: ${badgeRating}`,
      `- Views Badge: ${badgeViews}`
    ]
      .filter((line): line is string => line !== null)
      .join("\n");
  });

  const body = [
    "# Ghost Platform — Full Machine-Readable Catalog",
    "",
    `Generated: ${new Date().toISOString()}`,
    `Base URL: ${origin}`,
    `OpenAPI 3.1 Spec: ${origin}/api/v1/openapi.json`,
    "",
    "## Projects",
    ...(sections.length > 0 ? sections : ["No public projects available."])
  ].join("\n\n");

  return c.text(body, 200, {
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "public, max-age=300, stale-while-revalidate=600"
  });
});
