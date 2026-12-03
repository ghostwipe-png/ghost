import { Hono } from "hono";
import type { Env } from "../../../env.d";
import {
  findProjectById,
  findProjectBySlug,
  insertProject,
  listPublicProjects,
  recordDonationClick,
  recordProjectViewAndDailyRollup,
  restoreProject,
  searchProjectsFts,
  softDeleteProject,
  updateProjectRecord,
  type ProjectWithOwner
} from "../../../db/queries/projects";
import { findUserById } from "../../../db/queries/users";
import { randomUuid } from "../../../lib/crypto";
import { badRequest, conflict, forbidden, notFound, unauthorized } from "../../../lib/errors";
import { hashClientIp } from "../../../lib/ip";
import { slugify } from "../../../lib/slugify";
import { nowIso, todayUtcDateStr } from "../../../lib/time";
import { validateOptionalUrl } from "../../../lib/url";
import { createProjectSchema, updateProjectSchema } from "../../../lib/validators";
import { requireAuth, requireScope, type AuthContext } from "../../../middleware/auth";
import { idempotency } from "../../../middleware/idempotency";
import { renderMarkdown } from "../../../services/markdown";
import { computeRankScore } from "../../../services/ranking";
import { importProjectFromGithub } from "../../../services/github-import";
import { enqueueWebhookEvent } from "../../../services/webhook-delivery";
import { getFeatureFlags } from "../../../config/feature-flags";
import type { PublicProjectDto } from "../../../types/api";

interface GitHubPublicRepoItem {
  id: number;
  name: string;
  full_name: string;
  description: string | null;
  html_url: string;
  homepage: string | null;
  language: string | null;
  stargazers_count: number;
  forks_count: number;
  private: boolean;
  fork: boolean;
  archived: boolean;
  updated_at: string;
}

function normalizeRepoInput(input: string): string {
  const trimmed = input.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const cleaned = trimmed.replace(/^\/+|\/+$/g, "");
  return `https://github.com/${cleaned}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithTimeoutRetry(
  url: string,
  headers: Record<string, string>,
  maxRetries = 2
): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const res = await fetch(url, {
        headers,
        signal: AbortSignal.timeout(8000)
      });
      if (attempt < maxRetries && [502, 503, 504].includes(res.status)) {
        await sleep(250 * (attempt + 1));
        continue;
      }
      return res;
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries) {
        await sleep(250 * (attempt + 1));
        continue;
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Upstream GitHub fetch failed");
}

async function fetchPublicGithubRepos(
  username: string,
  githubToken?: string
): Promise<GitHubPublicRepoItem[]> {
  const cleanUser = username.trim().replace(/^@/, "");
  if (!/^[a-zA-Z0-9-]{1,39}$/.test(cleanUser)) {
    throw badRequest("Invalid GitHub username");
  }

  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "Ghost-Edge-Platform"
  };
  if (githubToken) {
    headers.Authorization = `Bearer ${githubToken}`;
  }

  const res = await fetchWithTimeoutRetry(
    `https://api.github.com/users/${encodeURIComponent(cleanUser)}/repos?type=owner&sort=updated&per_page=100`,
    headers
  );

  if (res.status === 404) {
    throw notFound("GitHub user not found");
  }
  if (!res.ok) {
    throw badRequest(`GitHub API error (${res.status}) while listing repositories`);
  }

  const data = (await res.json().catch(() => [])) as GitHubPublicRepoItem[];
  return Array.isArray(data)
    ? data.map((r) => ({
        id: r.id,
        name: r.name,
        full_name: r.full_name,
        description: r.description,
        html_url: r.html_url,
        homepage: r.homepage,
        language: r.language,
        stargazers_count: r.stargazers_count,
        forks_count: r.forks_count,
        private: r.private,
        fork: r.fork,
        archived: r.archived,
        updated_at: r.updated_at
      }))
    : [];
}

export function serializeProjectDto(p: ProjectWithOwner): PublicProjectDto {
  let techTags: string[] = [];
  let gallery: string[] = [];
  try {
    techTags = JSON.parse(p.tech_tags_json) as string[];
  } catch {
    techTags = [];
  }
  try {
    gallery = JSON.parse(p.gallery_images_json) as string[];
  } catch {
    gallery = [];
  }

  return {
    id: p.id,
    slug: p.slug,
    owner_username: p.owner_username,
    title: p.title,
    tagline: p.tagline,
    description_markdown: p.description,
    tech_tags: techTags,
    category: p.category,
    cover_image_url: p.cover_image_url,
    gallery_images: gallery,
    demo_url: p.demo_url,
    repo_url: p.repo_url,
    visibility: p.visibility,
    status: p.status,
    donation_url: p.donation_url,
    version: p.version,
    metrics: {
      likes: p.like_count,
      comments: p.comment_count,
      reviews: p.review_count,
      views: p.view_count,
      rank_score: p.rank_score
    },
    ratings: {
      overall: p.avg_overall,
      usefulness: p.avg_usefulness,
      code_quality: p.avg_code_quality,
      docs: p.avg_docs,
      support: p.avg_support
    },
    published_at: p.published_at,
    created_at: p.created_at,
    updated_at: p.updated_at
  };
}

export const projectsRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

projectsRoutes.get("/", async (c) => {
  c.header("Access-Control-Allow-Origin", "*");
  const q = (c.req.query("q") ?? "").trim();
  const tag = c.req.query("tag");
  const category = c.req.query("category");
  const hasDonation = c.req.query("has_donation") === "true";
  const cursor = c.req.query("cursor");
  const limitRaw = Number(c.req.query("limit") ?? "20");
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 50) : 20;

  const sortParam = c.req.query("sort") ?? "trending";
  const sort =
    sortParam === "newest" || sortParam === "top_rated" || sortParam === "most_discussed"
      ? sortParam
      : "trending";

  if (q.length > 0) {
    const matched = await searchProjectsFts(c.env.DB, q, limit);
    return c.json({ items: matched.map(serializeProjectDto), next_cursor: null });
  }

  const rows = await listPublicProjects(c.env.DB, {
    sort,
    category,
    tag,
    hasDonation,
    limit: limit + 1,
    cursor
  });

  let nextCursor: string | null = null;
  let pageRows = rows;
  if (rows.length > limit) {
    pageRows = rows.slice(0, limit);
    const last = pageRows[pageRows.length - 1]!;
    if (sort === "trending") nextCursor = `${last.rank_score}::${last.id}`;
    else if (sort === "newest") nextCursor = `${last.created_at}::${last.id}`;
    else if (sort === "top_rated") nextCursor = `${last.avg_overall}::${last.id}`;
    else nextCursor = `${last.comment_count}::${last.id}`;
  }

  return c.json({
    items: pageRows.map(serializeProjectDto),
    next_cursor: nextCursor
  });
});

projectsRoutes.get("/github-repos", requireAuth, async (c) => {
  const auth = c.get("auth")!;
  const username = (c.req.query("username") ?? auth.user.username ?? "").trim();
  if (!username) {
    throw badRequest("username is required");
  }
  const repos = await fetchPublicGithubRepos(username, c.env.GITHUB_TOKEN);
  return c.json({ username, repos });
});

projectsRoutes.post("/import-github", requireAuth, async (c) => {
  const body = (await c.req.json().catch(() => null)) as { repo_url?: string } | null;
  if (!body?.repo_url) throw badRequest("repo_url is required");
  const draft = await importProjectFromGithub(
    normalizeRepoInput(body.repo_url),
    c.env.GITHUB_TOKEN
  );
  return c.json({ draft });
});

projectsRoutes.post(
  "/import-github/batch",
  requireAuth,
  requireScope("projects:write"),
  idempotency("projects:batch-import"),
  async (c) => {
    const auth = c.get("auth")!;
    const ownerRow = await findUserById(c.env.DB, auth.user.id);
    if (!ownerRow) {
      throw unauthorized("Authenticated user record not found. Please sign in again.");
    }

    const body = (await c.req.json().catch(() => null)) as {
      repos?: string[];
      create?: boolean;
      category?: string;
    } | null;

    if (!Array.isArray(body?.repos) || body.repos.length === 0) {
      throw badRequest("repos array is required");
    }
    if (body.repos.length > 25) {
      throw badRequest("Maximum 25 repositories per batch import");
    }

    const settled = await Promise.allSettled(
      body.repos.map((r) => importProjectFromGithub(normalizeRepoInput(r), c.env.GITHUB_TOKEN))
    );

    const drafts = settled
      .filter(
        (s): s is PromiseFulfilledResult<Awaited<ReturnType<typeof importProjectFromGithub>>> =>
          s.status === "fulfilled"
      )
      .map((s) => s.value);

    const failures = settled
      .map((s, idx) =>
        s.status === "rejected"
          ? {
              repo: body.repos![idx],
              error: s.reason instanceof Error ? s.reason.message : "Failed to import repository"
            }
          : null
      )
      .filter((f): f is { repo: string; error: string } => f !== null);

    if (drafts.length === 0) {
      throw badRequest("Failed to import any of the requested repositories", { failures });
    }

    if (!body.create) {
      return c.json({ drafts, failures });
    }

    const createdProjects: PublicProjectDto[] = [];
    const now = nowIso();
    const defaultCategory = body.category?.trim() || "tooling";

    for (const draft of drafts) {
      const baseSlug =
        slugify(draft.slug || draft.title || "imported-project") || "imported-project";
      let slug = baseSlug;
      const existingBySlug = await findProjectBySlug(c.env.DB, slug);
      if (existingBySlug) {
        slug = `${baseSlug}-${randomUuid().slice(0, 6)}`;
      }

      const projectId = randomUuid();
      const versionId = randomUuid();
      await insertProject(c.env.DB, {
        id: projectId,
        versionId,
        ownerUserId: ownerRow.id,
        teamId: null,
        slug,
        title: draft.title,
        tagline: draft.tagline,
        description: draft.description,
        techTags: draft.tech_tags,
        category: defaultCategory,
        coverImageUrl: null,
        galleryImages: [],
        demoUrl: null,
        repoUrl: validateOptionalUrl(draft.repo_url),
        visibility: "public",
        status: "published",
        donationUrl: null,
        version: "0.1.0",
        now
      });

      const initialRank = computeRankScore({
        likes: 0,
        comments: 0,
        reviews: 0,
        publishedAtIso: now
      });
      await c.env.DB.prepare("UPDATE projects SET rank_score = ? WHERE id = ?")
        .bind(initialRank, projectId)
        .run();

      const created = await findProjectById(c.env.DB, projectId);
      if (created) {
        createdProjects.push(serializeProjectDto(created));
      }
    }

    return c.json({ drafts, created: createdProjects, failures }, 201);
  }
);

projectsRoutes.get("/:slug", async (c) => {
  c.header("Access-Control-Allow-Origin", "*");
  const project = await findProjectBySlug(c.env.DB, c.req.param("slug"));
  if (!project) throw notFound("Project not found");

  const viewer = c.get("auth")?.user;
  const isOwnerOrAdmin = viewer && (viewer.id === project.owner_user_id || viewer.role === "admin");

  if (project.visibility !== "public" || project.status !== "published") {
    if (!isOwnerOrAdmin) throw notFound("Project not found");
  }

  const viewerHash = await hashClientIp(c.req.raw.headers, c.env.IP_HASH_SALT);
  await recordProjectViewAndDailyRollup(c.env.DB, {
    viewId: randomUuid(),
    projectId: project.id,
    viewerHash,
    dayUtc: todayUtcDateStr(),
    now: nowIso()
  });

  return c.json({
    project: serializeProjectDto(project),
    description_html: renderMarkdown(project.description)
  });
});

projectsRoutes.post(
  "/",
  requireAuth,
  requireScope("projects:write"),
  idempotency("projects:create"),
  async (c) => {
    const auth = c.get("auth")!;
    const ownerRow = await findUserById(c.env.DB, auth.user.id);
    if (!ownerRow) {
      throw unauthorized("Authenticated user record not found. Please sign in again.");
    }

    const raw = await c.req.json().catch(() => null);
    const parsed = createProjectSchema.safeParse(raw);
    if (!parsed.success) {
      throw badRequest("Invalid project payload", parsed.error.flatten());
    }

    const slug = parsed.data.slug ?? slugify(parsed.data.title);
    const existing = await findProjectBySlug(c.env.DB, slug);
    if (existing && existing.owner_user_id === ownerRow.id) {
      throw conflict("You already have a project with this slug");
    }

    const projectId = randomUuid();
    const versionId = randomUuid();
    const now = nowIso();

    await insertProject(c.env.DB, {
      id: projectId,
      versionId,
      ownerUserId: ownerRow.id,
      teamId: null,
      slug,
      title: parsed.data.title,
      tagline: parsed.data.tagline,
      description: parsed.data.description,
      techTags: parsed.data.tech_tags,
      category: parsed.data.category,
      coverImageUrl: validateOptionalUrl(parsed.data.cover_image_url),
      galleryImages: parsed.data.gallery_images
        .map((u) => validateOptionalUrl(u))
        .filter((u): u is string => Boolean(u)),
      demoUrl: validateOptionalUrl(parsed.data.demo_url),
      repoUrl: validateOptionalUrl(parsed.data.repo_url),
      visibility: parsed.data.visibility,
      status: parsed.data.status,
      donationUrl: parsed.data.donation_url ?? null,
      version: parsed.data.version,
      now
    });

    const initialRank = computeRankScore({
      likes: 0,
      comments: 0,
      reviews: 0,
      publishedAtIso: parsed.data.status === "published" ? now : null
    });
    await c.env.DB.prepare("UPDATE projects SET rank_score = ? WHERE id = ?")
      .bind(initialRank, projectId)
      .run();

    const created = await findProjectById(c.env.DB, projectId);
    if (created && parsed.data.status === "published") {
      const flags = getFeatureFlags(c.env);
      if (flags.webhooks) {
        await enqueueWebhookEvent(c.env.DB, c.env.WEBHOOK_QUEUE, {
          ownerUserId: ownerRow.id,
          eventType: "project.published",
          payload: { project_id: created.id, slug: created.slug, version: created.version }
        });
      }
    }

    return c.json({ project: created ? serializeProjectDto(created) : null }, 201);
  }
);

projectsRoutes.patch("/:id", requireAuth, requireScope("projects:write"), async (c) => {
  const auth = c.get("auth")!;
  const project = await findProjectById(c.env.DB, c.req.param("id"));
  if (!project) throw notFound("Project not found");
  if (project.owner_user_id !== auth.user.id && auth.user.role !== "admin") {
    throw forbidden("Only the project owner can edit this project");
  }

  const raw = await c.req.json().catch(() => null);
  const parsed = updateProjectSchema.safeParse(raw);
  if (!parsed.success) {
    throw badRequest("Invalid update payload", parsed.error.flatten());
  }

  const now = nowIso();
  const nextStatus = parsed.data.status ?? project.status;
  const nextPublishedAt =
    nextStatus === "published" && !project.published_at ? now : project.published_at;
  const nextVersion = parsed.data.version ?? project.version;
  const versionChanged = nextVersion !== project.version;

  let existingTags: string[] = [];
  let existingGallery: string[] = [];
  try {
    existingTags = JSON.parse(project.tech_tags_json) as string[];
  } catch {
    existingTags = [];
  }
  try {
    existingGallery = JSON.parse(project.gallery_images_json) as string[];
  } catch {
    existingGallery = [];
  }

  await updateProjectRecord(c.env.DB, project.id, {
    title: parsed.data.title ?? project.title,
    tagline: parsed.data.tagline ?? project.tagline,
    description: parsed.data.description ?? project.description,
    techTags: parsed.data.tech_tags ?? existingTags,
    category: parsed.data.category ?? project.category,
    coverImageUrl:
      parsed.data.cover_image_url !== undefined
        ? validateOptionalUrl(parsed.data.cover_image_url)
        : project.cover_image_url,
    galleryImages:
      parsed.data.gallery_images !== undefined
        ? parsed.data.gallery_images
            .map((u) => validateOptionalUrl(u))
            .filter((u): u is string => Boolean(u))
        : existingGallery,
    demoUrl:
      parsed.data.demo_url !== undefined
        ? validateOptionalUrl(parsed.data.demo_url)
        : project.demo_url,
    repoUrl:
      parsed.data.repo_url !== undefined
        ? validateOptionalUrl(parsed.data.repo_url)
        : project.repo_url,
    visibility: parsed.data.visibility ?? project.visibility,
    status: nextStatus,
    donationUrl:
      parsed.data.donation_url !== undefined ? parsed.data.donation_url : project.donation_url,
    version: nextVersion,
    publishedAt: nextPublishedAt,
    now,
    ...(versionChanged
      ? { newVersionId: randomUuid(), changelog: parsed.data.changelog ?? `Release ${nextVersion}` }
      : {})
  });

  const updated = await findProjectById(c.env.DB, project.id);
  return c.json({ project: updated ? serializeProjectDto(updated) : null });
});

projectsRoutes.delete("/:id", requireAuth, requireScope("projects:write"), async (c) => {
  const auth = c.get("auth")!;
  const project = await findProjectById(c.env.DB, c.req.param("id"));
  if (!project) throw notFound("Project not found");
  if (project.owner_user_id !== auth.user.id && auth.user.role !== "admin") {
    throw forbidden("Not authorized to delete this project");
  }
  await softDeleteProject(c.env.DB, project.id, nowIso());
  return c.json({ deleted: true });
});

projectsRoutes.post("/:id/restore", requireAuth, async (c) => {
  const auth = c.get("auth")!;
  const project = await findProjectById(c.env.DB, c.req.param("id"));
  if (!project) throw notFound("Project not found");
  if (project.owner_user_id !== auth.user.id && auth.user.role !== "admin") {
    throw forbidden("Not authorized to restore this project");
  }
  await restoreProject(c.env.DB, project.id, nowIso());
  return c.json({ restored: true });
});

projectsRoutes.post("/:id/donate-click", async (c) => {
  const project = await findProjectById(c.env.DB, c.req.param("id"));
  if (!project || !project.donation_url) throw notFound("Donation link not configured");

  const viewer = c.get("auth")?.user ?? null;
  const ipHash = await hashClientIp(c.req.raw.headers, c.env.IP_HASH_SALT);

  await recordDonationClick(c.env.DB, {
    id: randomUuid(),
    projectId: project.id,
    userId: viewer?.id ?? null,
    ipHash,
    now: nowIso()
  });

  if (getFeatureFlags(c.env).webhooks) {
    await enqueueWebhookEvent(c.env.DB, c.env.WEBHOOK_QUEUE, {
      ownerUserId: project.owner_user_id,
      eventType: "donation.clicked",
      payload: { project_id: project.id, slug: project.slug }
    });
  }

  return c.json({ donation_url: project.donation_url, tracked: true });
});
