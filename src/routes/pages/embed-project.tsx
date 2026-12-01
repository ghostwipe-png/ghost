import { Hono } from "hono";
import type { Env } from "../../env.d";
import { findProjectBySlug } from "../../db/queries/projects";

export const embedProjectPageRoutes = new Hono<{ Bindings: Env }>();

embedProjectPageRoutes.get("/embed/projects/:slug", async (c) => {
  const project = await findProjectBySlug(c.env.DB, c.req.param("slug"));
  if (!project || project.visibility !== "public" || project.status !== "published") {
    return c.html(
      <div style="font-family:system-ui,sans-serif;padding:16px;color:#cbd5e1;background:#0f172a;border-radius:12px;">
        Project unavailable for embedding.
      </div>,
      404
    );
  }

  return c.html(
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{project.title} — Ghost Embed</title>
      </head>
      <body style="margin:0;padding:16px;background:#020617;color:#f8fafc;font-family:system-ui,-apple-system,sans-serif;">
        <div style="border:1px solid #1e293b;background:#0f172a;border-radius:16px;padding:18px;max-width:640px;">
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;color:#94a3b8;margin-bottom:8px;">
            <span>{project.category}</span>
            <span>v{project.version}</span>
          </div>
          <a
            href={`/projects/${project.slug}`}
            target="_blank"
            rel="noopener noreferrer"
            style="font-size:18px;font-weight:700;color:#f8fafc;text-decoration:none;"
          >
            {project.title}
          </a>
          <p style="margin:8px 0 14px;font-size:13px;color:#94a3b8;line-height:1.45;">
            {project.tagline}
          </p>
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;color:#64748b;border-top:1px solid #1e293b;padding-top:12px;">
            <span>
              ♥ {project.like_count} • 👁 {project.view_count}
            </span>
            <a
              href={`/projects/${project.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              style="color:#34d399;text-decoration:none;font-weight:600;"
            >
              View on Ghost →
            </a>
          </div>
        </div>
      </body>
    </html>
  );
});
