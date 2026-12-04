import { Hono } from "hono";
import type { Env } from "../env.d";
import { listPublicProjects } from "../db/queries/projects";

export const feedRoutes = new Hono<{ Bindings: Env }>();

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getBaseUrl(appUrl: string | undefined, requestUrl: string): string {
  const raw = appUrl && appUrl.trim().length > 0 ? appUrl.trim() : new URL(requestUrl).origin;
  return raw.replace(/\/+$/, "");
}

feedRoutes.get("/feed.xml", async (c) => {
  const origin = getBaseUrl(c.env.APP_URL, c.req.url);
  const category = c.req.query("category");
  const projects = await listPublicProjects(c.env.DB, {
    sort: "newest",
    category: category && category !== "all" ? category : undefined,
    limit: 30
  });

  const itemsXml = projects
    .map((p) => {
      const link = `${origin}/projects/${encodeURIComponent(p.slug)}`;
      const pubDate = new Date(p.published_at ?? p.created_at).toUTCString();
      const description = `${p.tagline} (v${p.version} • by @${p.owner_username})`;

      return `    <item>
      <title>${escapeXml(`${p.title} (v${p.version})`)}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="true">${escapeXml(link)}</guid>
      <pubDate>${escapeXml(pubDate)}</pubDate>
      <category>${escapeXml(p.category)}</category>
      <description>${escapeXml(description)}</description>
    </item>`;
    })
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Ghost — Published Projects</title>
    <link>${escapeXml(origin)}</link>
    <atom:link href="${escapeXml(`${origin}/feed.xml`)}" rel="self" type="application/rss+xml" />
    <description>Latest published developer projects and releases on Ghost.</description>
    <language>en-us</language>
    <lastBuildDate>${escapeXml(new Date().toUTCString())}</lastBuildDate>
${itemsXml}
  </channel>
</rss>`;

  return c.body(xml, 200, {
    "Content-Type": "application/rss+xml; charset=utf-8",
    "Cache-Control": "public, max-age=600, stale-while-revalidate=1200",
    "X-Content-Type-Options": "nosniff"
  });
});
