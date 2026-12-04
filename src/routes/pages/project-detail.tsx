import { Hono } from "hono";
import type { Env } from "../../env.d";
import { findProjectBySlug, recordProjectViewAndDailyRollup } from "../../db/queries/projects";
import { listReviewsByProject } from "../../db/queries/reviews";
import { listCommentsByProject } from "../../db/queries/comments";
import { getUnreadNotificationCount } from "../../db/queries/notifications";
import { notFound } from "../../lib/errors";
import { randomUuid } from "../../lib/crypto";
import { nowIso } from "../../lib/time";
import { evaluateProjectViewDedupe } from "../../lib/view-dedupe";
import type { AuthContext } from "../../middleware/auth";
import { renderMarkdown } from "../../services/markdown";
import { Layout } from "../../ui/components/Layout";
import { RatingBars } from "../../ui/components/RatingBars";
import { ReviewCard } from "../../ui/components/ReviewCard";
import { CommentTree } from "../../ui/components/CommentTree";
import { BookmarkButton } from "../../ui/components/BookmarkButton";
import { renderProjectDiscoveryWorkbench } from "../../components/project-discovery-workbench";

export const projectDetailPageRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

projectDetailPageRoutes.get("/projects/:slug", async (c) => {
  const project = await findProjectBySlug(c.env.DB, c.req.param("slug"));
  if (!project) throw notFound("Project not found");

  const viewer = c.get("auth")?.user ?? null;
  const isOwnerOrAdmin = viewer && (viewer.id === project.owner_user_id || viewer.role === "admin");
  if (project.visibility !== "public" || project.status !== "published") {
    if (!isOwnerOrAdmin) throw notFound("Project not found");
  }

  const envRecord = c.env as unknown as Record<string, unknown>;
  const kv =
    (envRecord.KV as Parameters<typeof evaluateProjectViewDedupe>[0]["kv"]) ??
    (envRecord.RATE_LIMIT_KV as Parameters<typeof evaluateProjectViewDedupe>[0]["kv"]) ??
    undefined;

  c.executionCtx.waitUntil(
    (async () => {
      try {
        const dedupe = await evaluateProjectViewDedupe({
          kv,
          projectId: project.id,
          request: c.req.raw,
          userId: viewer?.id ?? null
        });
        if (!dedupe.shouldRecord) return;

        await recordProjectViewAndDailyRollup(c.env.DB, {
          viewId: randomUuid(),
          projectId: project.id,
          viewerHash: dedupe.viewerHash,
          dayUtc: dedupe.dayUtc,
          now: nowIso()
        });
      } catch {
        // Non-blocking telemetry: never fail page rendering on analytics errors
      }
    })()
  );

  const unread = viewer ? await getUnreadNotificationCount(c.env.DB, viewer.id) : 0;
  const reviews = await listReviewsByProject(c.env.DB, project.id, "newest");
  const comments = await listCommentsByProject(c.env.DB, project.id);
  const bodyHtml = renderMarkdown(project.description);

  let tags: string[] = [];
  try {
    tags = JSON.parse(project.tech_tags_json) as string[];
  } catch {
    tags = [];
  }

  return c.html(
    <Layout
      title={`${project.title} — Ghost`}
      description={project.tagline}
      canonicalUrl={`${c.env.APP_URL}/projects/${project.slug}`}
      user={viewer}
      unreadNotifications={unread}
    >
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-8">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <a href={`/u/${project.owner_username}`} className="text-emerald-400 hover:underline">
                @{project.owner_username}
              </a>
              <span>•</span>
              <span>{project.category}</span>
              <span>•</span>
              <span className="font-mono">v{project.version}</span>
              <span>•</span>
              <span>{project.view_count} views</span>
            </div>
            <h1 className="text-3xl font-bold text-white">{project.title}</h1>
            <p className="text-base text-slate-300">{project.tagline}</p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                hx-post={`/api/v1/projects/${project.id}/like`}
                hx-swap="none"
                onclick="window.ghostToast('Toggled like', false)"
                className="px-4 py-2 rounded-xl text-sm font-medium bg-emerald-500 text-slate-950 hover:bg-emerald-400"
              >
                ♥ Like ({project.like_count})
              </button>
              <BookmarkButton projectId={project.id} />
              {project.repo_url && (
                <a
                  href={project.repo_url}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="px-3.5 py-2 rounded-xl text-sm bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-200"
                >
                  Repository ↗
                </a>
              )}
              {project.demo_url && (
                <a
                  href={project.demo_url}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="px-3.5 py-2 rounded-xl text-sm bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-200"
                >
                  Live Demo ↗
                </a>
              )}
              <a
                href={`/api/v1/projects/${project.id}/releases.md`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-2 rounded-xl text-xs bg-slate-900 border border-slate-800 hover:border-slate-700 text-emerald-300 font-mono"
              >
                releases.md ↗
              </a>
              <button
                type="button"
                onclick={`window.openReportModal('project','${project.id}')`}
                className="px-3 py-2 rounded-xl text-xs text-slate-400 hover:text-rose-400"
              >
                Report
              </button>
            </div>

            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {tags.map((t) => (
                  <span className="text-xs px-2.5 py-1 rounded-full bg-slate-900 border border-slate-800 text-slate-300">
                    #{t}
                  </span>
                ))}
              </div>
            )}
          </div>

          <article
            className="prose-ghost rounded-2xl bg-slate-900/60 border border-slate-800 p-6"
            dangerouslySetInnerHTML={{ __html: bodyHtml }}
          />

          <div
            dangerouslySetInnerHTML={{
              __html: renderProjectDiscoveryWorkbench({
                projectId: project.id,
                projectSlug: project.slug,
                currentVersion: project.version
              })
            }}
          />

          <section className="space-y-4">
            <h2 className="text-xl font-semibold text-white">Reviews ({reviews.length})</h2>
            {reviews.length === 0 ? (
              <p className="text-sm text-slate-500">No reviews yet.</p>
            ) : (
              <div className="space-y-3">
                {reviews.map((r) => (
                  <ReviewCard review={r} />
                ))}
              </div>
            )}
          </section>

          <section className="space-y-4">
            <h2 className="text-xl font-semibold text-white">Discussion ({comments.length})</h2>
            <CommentTree comments={comments} />
          </section>
        </div>

        <aside className="space-y-6">
          <RatingBars
            ratings={{
              overall: project.avg_overall,
              usefulness: project.avg_usefulness,
              code_quality: project.avg_code_quality,
              docs: project.avg_docs,
              support: project.avg_support,
              review_count: project.review_count
            }}
          />

          {project.donation_url && (
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
              <h3 className="text-sm font-semibold text-white">Support This Project</h3>
              <p className="text-xs text-slate-400">
                Support @{project.owner_username} directly via their configured tip/sponsorship
                link.
              </p>
              <button
                type="button"
                onclick={`fetch('/api/v1/projects/${project.id}/donate-click',{method:'POST',headers:{'X-Requested-With':'XMLHttpRequest'}}).then(r=>r.json()).then(d=>{if(d.donation_url)window.open(d.donation_url,'_blank','noopener,noreferrer')})`}
                className="w-full py-2 px-4 rounded-xl text-sm font-medium bg-amber-500/20 text-amber-300 border border-amber-500/40 hover:bg-amber-500/30"
              >
                Sponsor / Tip ↗
              </button>
            </div>
          )}
        </aside>
      </div>
    </Layout>
  );
});
