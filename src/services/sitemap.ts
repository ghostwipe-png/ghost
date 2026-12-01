import type { D1Database, KVNamespace } from "@cloudflare/workers-types";
import { queryMany } from "../db/client";

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function buildAndCacheSitemap(
  db: D1Database,
  kv: KVNamespace,
  appUrl: string
): Promise<string> {
  const base = appUrl.replace(/\/+$/, "");
  const projects = await queryMany<{ slug: string; updated_at: string }>(
    db,
    `SELECT slug, updated_at FROM projects
     WHERE visibility = 'public' AND status = 'published' AND deleted_at IS NULL
     ORDER BY updated_at DESC LIMIT 500`
  );
  const users = await queryMany<{ username: string; updated_at: string }>(
    db,
    `SELECT username, updated_at FROM users
     WHERE deleted_at IS NULL AND banned_at IS NULL
     ORDER BY created_at DESC LIMIT 500`
  );

  const urls: string[] = [
    `<url><loc>${escapeXml(`${base}/`)}</loc><changefreq>hourly</changefreq></url>`,
    `<url><loc>${escapeXml(`${base}/projects`)}</loc><changefreq>hourly</changefreq></url>`
  ];

  for (const p of projects) {
    urls.push(
      `<url><loc>${escapeXml(`${base}/projects/${p.slug}`)}</loc><lastmod>${escapeXml(p.updated_at)}</lastmod><changefreq>daily</changefreq></url>`
    );
  }
  for (const u of users) {
    urls.push(
      `<url><loc>${escapeXml(`${base}/u/${u.username}`)}</loc><lastmod>${escapeXml(u.updated_at)}</lastmod><changefreq>weekly</changefreq></url>`
    );
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>`;
  await kv.put("seo:sitemap_xml", xml, { expirationTtl: 86400 });
  return xml;
}
