import { Hono } from "hono";
import type { Env } from "./env.d";
import { globalErrorHandler } from "./middleware/error-handler";
import { requestIdMiddleware } from "./middleware/request-id";
import { securityHeadersMiddleware } from "./middleware/security-headers";
import { csrfMiddleware } from "./middleware/csrf";
import { optionalAuthMiddleware } from "./middleware/auth";
import { getCdnObject } from "./services/storage";
import { buildAndCacheSitemap } from "./services/sitemap";
import { listPublicProjects } from "./db/queries/projects";
import { healthzRoutes } from "./routes/api/v1/healthz";
import { openapiRoutes } from "./routes/api/v1/openapi";
import { authRoutes } from "./routes/api/v1/auth";
import { passkeyAuthRoutes } from "./routes/api/v1/auth-passkeys";
import { usersRoutes } from "./routes/api/v1/users";
import { userManifestRoutes } from "./routes/api/v1/user-manifest";
import { projectsTrendingRoutes } from "./routes/api/v1/projects-trending";
import { projectsSearchRoutes } from "./routes/api/v1/projects-search";
import { projectsRoutes } from "./routes/api/v1/projects";
import { releasesRoutes } from "./routes/api/v1/releases";
import { releasesLatestRoutes } from "./routes/api/v1/releases-latest";
import { releasesCompareRoutes } from "./routes/api/v1/releases-compare";
import { releasesRollbackRoutes } from "./routes/api/v1/releases-rollback";
import { releasesMarkdownRoutes } from "./routes/api/v1/releases-markdown";
import { releasesFeedRoutes } from "./routes/api/v1/releases-feed";
import { releasesIdempotentRoutes } from "./routes/api/v1/releases-idempotent";
import { releasesGateRoutes } from "./routes/api/v1/releases-gate";
import { projectContextRoutes } from "./routes/api/v1/project-context";
import { projectPulseRoutes } from "./routes/api/v1/project-pulse";
import { projectAttestationRoutes } from "./routes/api/v1/project-attestation";
import { projectStackRoutes } from "./routes/api/v1/project-stack";
import { projectDigestRoutes } from "./routes/api/v1/project-digest";
import { projectHealthRoutes } from "./routes/api/v1/project-health";
import { projectCachePurgeRoutes } from "./routes/api/v1/project-cache-purge";
import { feedActivityRoutes } from "./routes/api/v1/feed-activity";
import { likesRoutes } from "./routes/api/v1/likes";
import { commentsRoutes } from "./routes/api/v1/comments";
import { reviewsRoutes } from "./routes/api/v1/reviews";
import { bookmarksRoutes } from "./routes/api/v1/bookmarks";
import { notificationsRoutes } from "./routes/api/v1/notifications";
import { reportsRoutes } from "./routes/api/v1/reports";
import { uploadsRoutes } from "./routes/api/v1/uploads";
import { meRoutes } from "./routes/api/v1/me";
import { keysRoutes } from "./routes/api/v1/keys";
import { keysRotateRoutes } from "./routes/api/v1/keys-rotate";
import { statusApiRoutes } from "./routes/api/v1/status";
import { statusDiagnosticsRoutes } from "./routes/api/v1/status-diagnostics";
import { statusQuotasRoutes } from "./routes/api/v1/status-quotas";
import { proxyRoutes } from "./routes/api/v1/proxy";
import { webhooksRoutes } from "./routes/api/v1/webhooks";
import { webhookDeliveriesRoutes } from "./routes/api/v1/webhook-deliveries";
import { webhookBulkReplayRoutes } from "./routes/api/v1/webhook-bulk-replay";
import { webhookTestRoutes } from "./routes/api/v1/webhook-test";
import { webhookRotateSecretRoutes } from "./routes/api/v1/webhook-rotate-secret";
import { adminReportsRoutes } from "./routes/api/admin/reports";
import { adminUsersRoutes } from "./routes/api/admin/users";
import { adminAuditRoutes } from "./routes/api/admin/audit";
import { adminApiRoutes } from "./routes/api/admin";
import { feedPageRoutes } from "./routes/pages/feed";
import { projectDetailPageRoutes } from "./routes/pages/project-detail";
import { authPageRoutes } from "./routes/pages/auth";
import { studioPageRoutes } from "./routes/pages/studio";
import { accountPageRoutes } from "./routes/pages/account";
import { adminPageRoutes } from "./routes/pages/admin";
import { oauthRoutes } from "./routes/api/v1/oauth";
import { settingsPageRoutes } from "./routes/pages/settings";
import { adminReportsPageRoutes } from "./routes/pages/admin-reports";
import { analyticsPageRoutes } from "./routes/pages/analytics";
import { bookmarksPageRoutes } from "./routes/pages/bookmarks";
import { embedProjectPageRoutes } from "./routes/pages/embed-project";
import { homePageRoutes } from "./routes/pages/home";
import { moderationLogPageRoutes } from "./routes/pages/moderation-log";
import { notificationPageRoutes } from "./routes/pages/notifications";
import { onboardingPageRoutes } from "./routes/pages/onboarding";
import { profilePageRoutes } from "./routes/pages/profile";
import { projectEditPageRoutes } from "./routes/pages/project-edit";
import { projectNewPageRoutes } from "./routes/pages/project-new";
import { projectsBrowsePageRoutes } from "./routes/pages/projects-browse";
import { searchPageRoutes } from "./routes/pages/search";
import { statusPageRoutes } from "./routes/pages/status";
import { githubReposRoutes } from "./routes/api/v1/github-repos";
import { githubReposPageRoutes } from "./routes/pages/github-repos";
import { authLoginPageRoutes } from "./routes/pages/auth-login";
import { authSignupPageRoutes } from "./routes/pages/auth-signup";
import { authResetPageRoutes } from "./routes/pages/auth-reset";
import { badgeRoutes } from "./routes/badge";
import { llmsRoutes } from "./routes/llms";

export function createApp() {
  const app = new Hono<{
    Bindings: Env;
    Variables: {
      requestId: string;
      isSuperAdmin?: boolean;
      user?: {
        id: string;
        username: string;
        display_name?: string | null;
        bio?: string;
        avatar_url?: string | null;
        website?: string | null;
        location?: string | null;
        role: string;
        status?: string;
        auth_provider?: string | null;
        admin_granted_by?: string | null;
        reputation?: number;
        created_at?: string;
        email?: string;
        email_verified_at?: string | null;
      };
      auth?: {
        user: {
          id: string;
          username: string;
          display_name: string;
          bio: string;
          avatar_url: string | null;
          website: string | null;
          location: string | null;
          role: "user" | "moderator" | "admin";
          status?: "active" | "suspended" | "banned";
          reputation: number;
          created_at: string;
          email_verified_at: string | null;
        };
        sessionId?: string;
        apiKeyScopes?: ("projects:read" | "projects:write" | "profile:read")[];
      };
    };
  }>();

  app.use("*", requestIdMiddleware);
  app.use("*", securityHeadersMiddleware);
  app.use("*", csrfMiddleware);
  app.use("*", optionalAuthMiddleware);

  // Sync c.get("auth")?.user to c.set("user", ...) for admin middleware compatibility
  app.use("*", async (c, next) => {
    const authCtx = c.get("auth");
    if (authCtx?.user) {
      c.set("user", authCtx.user);
    }
    await next();
  });

  app.use("*", async (c, next) => {
    const start = Date.now();
    await next();

    if (c.get("auth")) {
      c.header("Cache-Control", "no-store, no-cache, must-revalidate, private");
    }

    const durationMs = Date.now() - start;
    if (durationMs > 1500 || c.res.status >= 500) {
      console.log(
        JSON.stringify({
          level: c.res.status >= 500 ? "error" : "warn",
          requestId: c.get("requestId"),
          method: c.req.method,
          path: new URL(c.req.url).pathname,
          status: c.res.status,
          durationMs,
          userId: c.get("auth")?.user.id ?? null
        })
      );
    }
  });

  app.route("/healthz", healthzRoutes);
  app.route("/api/v1/health", healthzRoutes);
  app.route("/api/v1/openapi.json", openapiRoutes);
  app.route("/api/v1/auth", authRoutes);
  app.route("/api/v1/auth", oauthRoutes);
  app.route("/api/v1/auth/passkeys", passkeyAuthRoutes);
  app.route("/api/v1/users", usersRoutes);
  app.route("/api/v1/users", userManifestRoutes);
  app.route("/api/v1/feed", feedActivityRoutes);

  // Subpath and collection project routes before catch-all project routes
  app.route("/api/v1/projects", projectsTrendingRoutes);
  app.route("/api/v1/projects", projectsSearchRoutes);
  app.route("/api/v1/projects", releasesLatestRoutes);
  app.route("/api/v1/projects", releasesCompareRoutes);
  app.route("/api/v1/projects", releasesRollbackRoutes);
  app.route("/api/v1/projects", releasesMarkdownRoutes);
  app.route("/api/v1/projects", releasesFeedRoutes);
  app.route("/api/v1/projects", releasesIdempotentRoutes);
  app.route("/api/v1/projects", releasesGateRoutes);
  app.route("/api/v1/projects", releasesRoutes);
  app.route("/api/v1/projects", projectContextRoutes);
  app.route("/api/v1/projects", projectPulseRoutes);
  app.route("/api/v1/projects", projectAttestationRoutes);
  app.route("/api/v1/projects", projectStackRoutes);
  app.route("/api/v1/projects", projectDigestRoutes);
  app.route("/api/v1/projects", projectHealthRoutes);
  app.route("/api/v1/projects", projectCachePurgeRoutes);
  app.route("/api/v1/projects", likesRoutes);
  app.route("/api/v1/projects", commentsRoutes);
  app.route("/api/v1/projects", reviewsRoutes);
  app.route("/api/v1/projects", statusApiRoutes);
  app.route("/api/v1/projects", proxyRoutes);
  app.route("/api/v1/projects", projectsRoutes);

  app.route("/api/v1/bookmarks", bookmarksRoutes);
  app.route("/api/v1/notifications", notificationsRoutes);
  app.route("/api/v1/reports", reportsRoutes);
  app.route("/api/v1/uploads", uploadsRoutes);
  app.route("/api/v1/me", meRoutes);
  app.route("/api/v1/keys", keysRoutes);
  app.route("/api/v1/keys", keysRotateRoutes);
  app.route("/api/v1/status", statusDiagnosticsRoutes);
  app.route("/api/v1/status", statusQuotasRoutes);
  app.route("/api/v1/webhooks", webhooksRoutes);
  app.route("/api/v1/webhooks", webhookDeliveriesRoutes);
  app.route("/api/v1/webhooks", webhookBulkReplayRoutes);
  app.route("/api/v1/webhooks", webhookTestRoutes);
  app.route("/api/v1/webhooks", webhookRotateSecretRoutes);
  app.route("/api/v1/github", githubReposRoutes);

  app.route("/api/admin/reports", adminReportsRoutes);
  app.route("/api/admin/users", adminUsersRoutes);
  app.route("/api/admin/audit", adminAuditRoutes);
  app.route("/api/v1/admin", adminApiRoutes);

  app.route("/", feedPageRoutes);
  app.route("/", projectDetailPageRoutes);
  app.route("/", authPageRoutes);
  app.route("/", studioPageRoutes);
  app.route("/", accountPageRoutes);
  app.route("/", adminPageRoutes);
  app.route("/", settingsPageRoutes);
  app.route("/", adminReportsPageRoutes);
  app.route("/", analyticsPageRoutes);
  app.route("/", bookmarksPageRoutes);
  app.route("/", embedProjectPageRoutes);
  app.route("/", homePageRoutes);
  app.route("/", moderationLogPageRoutes);
  app.route("/", notificationPageRoutes);
  app.route("/", onboardingPageRoutes);
  app.route("/", profilePageRoutes);
  app.route("/", projectEditPageRoutes);
  app.route("/", projectNewPageRoutes);
  app.route("/", projectsBrowsePageRoutes);
  app.route("/", searchPageRoutes);
  app.route("/", statusPageRoutes);
  app.route("/", githubReposPageRoutes);
  app.route("/", authLoginPageRoutes);
  app.route("/", authSignupPageRoutes);
  app.route("/", authResetPageRoutes);
  app.route("/", badgeRoutes);
  app.route("/", llmsRoutes);

  app.get("/rss.xml", async (c) => {
    const rawOrigin =
      c.env.APP_URL && c.env.APP_URL.trim().length > 0
        ? c.env.APP_URL.trim()
        : new URL(c.req.url).origin;
    const origin = rawOrigin.replace(/\/+$/, "");
    const category = c.req.query("category");
    const projects = await listPublicProjects(c.env.DB, {
      sort: "newest",
      category: category && category !== "all" ? category : undefined,
      limit: 30
    });

    const esc = (s: string) =>
      s
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");

    const items = projects
      .map((p) => {
        const link = `${origin}/projects/${encodeURIComponent(p.slug)}`;
        const pubDate = new Date(p.published_at ?? p.created_at).toUTCString();
        return `    <item>
      <title>${esc(`${p.title} (v${p.version})`)}</title>
      <link>${esc(link)}</link>
      <guid isPermaLink="true">${esc(link)}</guid>
      <pubDate>${esc(pubDate)}</pubDate>
      <category>${esc(p.category)}</category>
      <description>${esc(`${p.tagline} — @${p.owner_username}`)}</description>
    </item>`;
      })
      .join("\n");

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Ghost — Published Projects</title>
    <link>${esc(origin)}</link>
    <description>Latest published developer projects on Ghost.</description>
${items}
  </channel>
</rss>`;

    return c.body(xml, 200, {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=600, stale-while-revalidate=1200",
      "X-Content-Type-Options": "nosniff"
    });
  });

  app.get("/favicon.ico", (c) => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#020617"/><circle cx="16" cy="16" r="7" fill="#34d399"/></svg>`;
    return c.body(svg, 200, {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=86400"
    });
  });

  app.get("/sitemap.xml", async (c) => {
    const cached = await c.env.KV.get("seo:sitemap_xml");
    if (cached) {
      return c.text(cached, 200, { "Content-Type": "application/xml; charset=utf-8" });
    }
    const xml = await buildAndCacheSitemap(c.env.DB, c.env.KV, c.env.APP_URL);
    return c.text(xml, 200, { "Content-Type": "application/xml; charset=utf-8" });
  });

  app.get("/cdn/*", async (c) => {
    const key = c.req.path.replace(/^\/cdn\/?/, "");
    const obj = await getCdnObject(c.env.MEDIA_BUCKET, key);
    return new Response(obj.body as BodyInit, {
      status: 200,
      headers: {
        "Content-Type": obj.contentType,
        "Cache-Control": obj.cacheControl
      }
    });
  });

  app.onError(globalErrorHandler);

  return app;
}
