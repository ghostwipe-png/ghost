import { Hono } from "hono";
import type { Env } from "./env.d";
import { globalErrorHandler } from "./middleware/error-handler";
import { requestIdMiddleware } from "./middleware/request-id";
import { securityHeadersMiddleware } from "./middleware/security-headers";
import { csrfMiddleware } from "./middleware/csrf";
import { optionalAuthMiddleware } from "./middleware/auth";
import { getCdnObject } from "./services/storage";
import { buildAndCacheSitemap } from "./services/sitemap";
import { healthzRoutes } from "./routes/api/v1/healthz";
import { openapiRoutes } from "./routes/api/v1/openapi";
import { authRoutes } from "./routes/api/v1/auth";
import { usersRoutes } from "./routes/api/v1/users";
import { projectsRoutes } from "./routes/api/v1/projects";
import { likesRoutes } from "./routes/api/v1/likes";
import { commentsRoutes } from "./routes/api/v1/comments";
import { reviewsRoutes } from "./routes/api/v1/reviews";
import { bookmarksRoutes } from "./routes/api/v1/bookmarks";
import { notificationsRoutes } from "./routes/api/v1/notifications";
import { reportsRoutes } from "./routes/api/v1/reports";
import { uploadsRoutes } from "./routes/api/v1/uploads";
import { meRoutes } from "./routes/api/v1/me";
import { keysRoutes } from "./routes/api/v1/keys";
import { statusApiRoutes } from "./routes/api/v1/status";
import { proxyRoutes } from "./routes/api/v1/proxy";
import { webhooksRoutes } from "./routes/api/v1/webhooks";
import { adminReportsRoutes } from "./routes/api/admin/reports";
import { adminUsersRoutes } from "./routes/api/admin/users";
import { adminAuditRoutes } from "./routes/api/admin/audit";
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
  app.route("/api/v1/users", usersRoutes);
  app.route("/api/v1/projects", projectsRoutes);
  app.route("/api/v1/projects", likesRoutes);
  app.route("/api/v1/projects", commentsRoutes);
  app.route("/api/v1/projects", reviewsRoutes);
  app.route("/api/v1/bookmarks", bookmarksRoutes);
  app.route("/api/v1/notifications", notificationsRoutes);
  app.route("/api/v1/reports", reportsRoutes);
  app.route("/api/v1/uploads", uploadsRoutes);
  app.route("/api/v1/me", meRoutes);
  app.route("/api/v1/keys", keysRoutes);
  app.route("/api/v1/projects", statusApiRoutes);
  app.route("/api/v1/projects", proxyRoutes);
  app.route("/api/v1/webhooks", webhooksRoutes);

  app.route("/api/admin/reports", adminReportsRoutes);
  app.route("/api/admin/users", adminUsersRoutes);
  app.route("/api/admin/audit", adminAuditRoutes);
  app.route("/api/v1/auth", oauthRoutes);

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
  app.route("/api/v1/github", githubReposRoutes);
  app.route("/", githubReposPageRoutes);
  app.route("/", authLoginPageRoutes);
  app.route("/", authSignupPageRoutes);
  app.route("/", authResetPageRoutes);
  app.route("/", badgeRoutes);
  app.route("/", llmsRoutes);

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
