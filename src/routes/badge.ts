import { Hono } from "hono";
import type { Env } from "../env.d";
import { findProjectBySlug } from "../db/queries/projects";

export const badgeRoutes = new Hono<{ Bindings: Env }>();

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function estimateWidth(text: string): number {
  return Math.max(44, text.length * 6.8 + 16);
}

function renderShieldSvg(leftText: string, rightText: string, accentHex = "#10b981"): string {
  const safeLeft = escapeXml(leftText);
  const safeRight = escapeXml(rightText);
  const leftW = estimateWidth(leftText);
  const rightW = estimateWidth(rightText);
  const totalW = leftW + rightW;
  const leftCenter = leftW / 2;
  const rightCenter = leftW + rightW / 2;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="20" role="img" aria-label="${safeLeft}: ${safeRight}">
  <title>${safeLeft}: ${safeRight}</title>
  <linearGradient id="g" x2="0" y2="100%">
    <stop offset="0" stop-color="#fff" stop-opacity=".12"/>
    <stop offset="1" stop-opacity=".12"/>
  </linearGradient>
  <clipPath id="r">
    <rect width="${totalW}" height="20" rx="4" fill="#fff"/>
  </clipPath>
  <g clip-path="url(#r)">
    <rect width="${leftW}" height="20" fill="#0f172a"/>
    <rect x="${leftW}" width="${rightW}" height="20" fill="${accentHex}"/>
    <rect width="${totalW}" height="20" fill="url(#g)"/>
  </g>
  <g fill="#fff" text-anchor="middle" font-family="ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace" text-rendering="geometricPrecision" font-size="11">
    <text x="${leftCenter.toFixed(1)}" y="14" fill="#e2e8f0">${safeLeft}</text>
    <text x="${rightCenter.toFixed(1)}" y="14" font-weight="600" fill="#020617">${safeRight}</text>
  </g>
</svg>`;
}

badgeRoutes.get("/badge/:slug/:metric.svg", async (c) => {
  const slug = c.req.param("slug");
  const metric = c.req.param("metric");

  const project = await findProjectBySlug(c.env.DB, slug);
  const isPublicPublished =
    project && project.visibility === "public" && project.status === "published";

  let label = "ghost";
  let value = "not found";
  let color = "#475569";

  if (isPublicPublished) {
    switch (metric) {
      case "rating": {
        label = "ghost rating";
        const ratingVal = Number(project.avg_overall ?? 0);
        value =
          project.review_count > 0 ? `${ratingVal.toFixed(1)}/5 (${project.review_count})` : "new";
        color = "#10b981";
        break;
      }
      case "views": {
        label = "ghost views";
        value = String(project.view_count ?? 0);
        color = "#34d399";
        break;
      }
      case "likes": {
        label = "ghost likes";
        value = String(project.like_count ?? 0);
        color = "#10b981";
        break;
      }
      case "version": {
        label = "ghost release";
        value = `v${project.version}`;
        color = "#38bdf8";
        break;
      }
      default: {
        label = "ghost";
        value = project.title;
        color = "#10b981";
        break;
      }
    }
  }

  const svg = renderShieldSvg(label, value, color);
  return c.body(svg, 200, {
    "Content-Type": "image/svg+xml; charset=utf-8",
    "Cache-Control": isPublicPublished
      ? "public, max-age=300, stale-while-revalidate=600"
      : "public, max-age=60",
    "X-Content-Type-Options": "nosniff"
  });
});
