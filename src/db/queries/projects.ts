import type { D1Database } from "@cloudflare/workers-types";
import type { ProjectRecord, ProjectStatus, ProjectVisibility } from "../../types/models";
import { executeStmt, prep, queryMany, queryOne } from "../client";
import { runBatch } from "../transactions";

export interface ProjectWithOwner extends ProjectRecord {
  owner_username: string;
  owner_display_name: string;
}

export async function findProjectById(
  db: D1Database,
  id: string
): Promise<ProjectWithOwner | null> {
  return queryOne<ProjectWithOwner>(
    db,
    `SELECT p.*, u.username AS owner_username, u.display_name AS owner_display_name
     FROM projects p
     JOIN users u ON u.id = p.owner_user_id
     WHERE p.id = ? AND p.deleted_at IS NULL AND u.deleted_at IS NULL`,
    [id]
  );
}

export async function findProjectBySlug(
  db: D1Database,
  slug: string
): Promise<ProjectWithOwner | null> {
  return queryOne<ProjectWithOwner>(
    db,
    `SELECT p.*, u.username AS owner_username, u.display_name AS owner_display_name
     FROM projects p
     JOIN users u ON u.id = p.owner_user_id
     WHERE p.slug = ? AND p.deleted_at IS NULL AND u.deleted_at IS NULL
     ORDER BY CASE WHEN p.visibility = 'public' AND p.status = 'published' THEN 0 ELSE 1 END, p.created_at DESC
     LIMIT 1`,
    [slug]
  );
}

export async function findProjectByOwnerAndSlug(
  db: D1Database,
  ownerUsername: string,
  slug: string
): Promise<ProjectWithOwner | null> {
  return queryOne<ProjectWithOwner>(
    db,
    `SELECT p.*, u.username AS owner_username, u.display_name AS owner_display_name
     FROM projects p
     JOIN users u ON u.id = p.owner_user_id
     WHERE lower(u.username) = lower(?) AND p.slug = ? AND p.deleted_at IS NULL AND u.deleted_at IS NULL`,
    [ownerUsername, slug]
  );
}

export async function insertProject(
  db: D1Database,
  input: {
    id: string;
    versionId: string;
    ownerUserId: string;
    teamId: string | null;
    slug: string;
    title: string;
    tagline: string;
    description: string;
    techTags: string[];
    category: string;
    coverImageUrl: string | null;
    galleryImages: string[];
    demoUrl: string | null;
    repoUrl: string | null;
    visibility: ProjectVisibility;
    status: ProjectStatus;
    donationUrl: string | null;
    version: string;
    now: string;
  }
): Promise<void> {
  const publishedAt = input.status === "published" ? input.now : null;
  await runBatch(db, [
    prep(
      db,
      `INSERT INTO projects (
        id, owner_user_id, team_id, slug, title, tagline, description,
        tech_tags_json, category, cover_image_url, gallery_images_json,
        demo_url, repo_url, visibility, status, donation_url, version,
        published_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.id,
        input.ownerUserId,
        input.teamId,
        input.slug,
        input.title,
        input.tagline,
        input.description,
        JSON.stringify(input.techTags),
        input.category,
        input.coverImageUrl,
        JSON.stringify(input.galleryImages),
        input.demoUrl,
        input.repoUrl,
        input.visibility,
        input.status,
        input.donationUrl,
        input.version,
        publishedAt,
        input.now,
        input.now
      ]
    ),
    prep(
      db,
      `INSERT INTO project_versions (id, project_id, version, changelog, created_at)
       VALUES (?, ?, ?, ?, ?)`,
      [input.versionId, input.id, input.version, "Initial release", input.now]
    )
  ]);
}

export async function updateProjectRecord(
  db: D1Database,
  projectId: string,
  input: {
    title: string;
    tagline: string;
    description: string;
    techTags: string[];
    category: string;
    coverImageUrl: string | null;
    galleryImages: string[];
    demoUrl: string | null;
    repoUrl: string | null;
    visibility: ProjectVisibility;
    status: ProjectStatus;
    donationUrl: string | null;
    version: string;
    publishedAt: string | null;
    now: string;
    newVersionId?: string;
    changelog?: string;
  }
): Promise<void> {
  const stmts = [
    prep(
      db,
      `UPDATE projects
       SET title = ?, tagline = ?, description = ?, tech_tags_json = ?, category = ?,
           cover_image_url = ?, gallery_images_json = ?, demo_url = ?, repo_url = ?,
           visibility = ?, status = ?, donation_url = ?, version = ?, published_at = ?, updated_at = ?
       WHERE id = ? AND deleted_at IS NULL`,
      [
        input.title,
        input.tagline,
        input.description,
        JSON.stringify(input.techTags),
        input.category,
        input.coverImageUrl,
        JSON.stringify(input.galleryImages),
        input.demoUrl,
        input.repoUrl,
        input.visibility,
        input.status,
        input.donationUrl,
        input.version,
        input.publishedAt,
        input.now,
        projectId
      ]
    )
  ];

  if (input.newVersionId) {
    stmts.push(
      prep(
        db,
        `INSERT INTO project_versions (id, project_id, version, changelog, created_at)
         VALUES (?, ?, ?, ?, ?)`,
        [
          input.newVersionId,
          projectId,
          input.version,
          input.changelog ?? `Release ${input.version}`,
          input.now
        ]
      )
    );
  }

  await runBatch(db, stmts);
}

export async function softDeleteProject(
  db: D1Database,
  projectId: string,
  now: string
): Promise<void> {
  await executeStmt(db, "UPDATE projects SET deleted_at = ?, updated_at = ? WHERE id = ?", [
    now,
    now,
    projectId
  ]);
}

export async function restoreProject(
  db: D1Database,
  projectId: string,
  now: string
): Promise<void> {
  await executeStmt(db, "UPDATE projects SET deleted_at = NULL, updated_at = ? WHERE id = ?", [
    now,
    projectId
  ]);
}

export async function listPublicProjects(
  db: D1Database,
  opts: {
    sort: "trending" | "newest" | "top_rated" | "most_discussed";
    category?: string;
    tag?: string;
    hasDonation?: boolean;
    limit: number;
    cursor?: string;
  }
): Promise<ProjectWithOwner[]> {
  const where: string[] = [
    "p.visibility = 'public'",
    "p.status = 'published'",
    "p.deleted_at IS NULL",
    "u.deleted_at IS NULL"
  ];
  const params: (string | number)[] = [];

  if (opts.category && opts.category !== "all") {
    where.push("p.category = ?");
    params.push(opts.category);
  }
  if (opts.tag) {
    where.push("lower(p.tech_tags_json) LIKE ?");
    params.push(`%${opts.tag.toLowerCase()}%`);
  }
  if (opts.hasDonation) {
    where.push("p.donation_url IS NOT NULL AND p.donation_url != ''");
  }

  let orderBy = "p.rank_score DESC, p.id DESC";
  if (opts.sort === "newest") {
    orderBy = "p.created_at DESC, p.id DESC";
  } else if (opts.sort === "top_rated") {
    orderBy = "p.avg_overall DESC, p.review_count DESC, p.id DESC";
  } else if (opts.sort === "most_discussed") {
    orderBy = "p.comment_count DESC, p.review_count DESC, p.id DESC";
  }

  if (opts.cursor) {
    const [cursorScoreOrDate, cursorId] = opts.cursor.split("::");
    if (cursorScoreOrDate && cursorId) {
      if (opts.sort === "trending") {
        where.push("(p.rank_score < ? OR (p.rank_score = ? AND p.id < ?))");
        params.push(Number(cursorScoreOrDate), Number(cursorScoreOrDate), cursorId);
      } else if (opts.sort === "newest") {
        where.push("(p.created_at < ? OR (p.created_at = ? AND p.id < ?))");
        params.push(cursorScoreOrDate, cursorScoreOrDate, cursorId);
      } else if (opts.sort === "top_rated") {
        where.push("(p.avg_overall < ? OR (p.avg_overall = ? AND p.id < ?))");
        params.push(Number(cursorScoreOrDate), Number(cursorScoreOrDate), cursorId);
      } else {
        where.push("(p.comment_count < ? OR (p.comment_count = ? AND p.id < ?))");
        params.push(Number(cursorScoreOrDate), Number(cursorScoreOrDate), cursorId);
      }
    }
  }

  params.push(opts.limit);
  return queryMany<ProjectWithOwner>(
    db,
    `SELECT p.*, u.username AS owner_username, u.display_name AS owner_display_name
     FROM projects p
     JOIN users u ON u.id = p.owner_user_id
     WHERE ${where.join(" AND ")}
     ORDER BY ${orderBy}
     LIMIT ?`,
    params
  );
}

export async function listProjectsByOwner(
  db: D1Database,
  ownerUserId: string,
  includePrivate: boolean
): Promise<ProjectWithOwner[]> {
  const visClause = includePrivate ? "" : "AND p.visibility = 'public' AND p.status = 'published'";
  return queryMany<ProjectWithOwner>(
    db,
    `SELECT p.*, u.username AS owner_username, u.display_name AS owner_display_name
     FROM projects p
     JOIN users u ON u.id = p.owner_user_id
     WHERE p.owner_user_id = ? AND p.deleted_at IS NULL ${visClause}
     ORDER BY p.created_at DESC`,
    [ownerUserId]
  );
}

export async function searchProjectsFts(
  db: D1Database,
  queryStr: string,
  limit = 20
): Promise<ProjectWithOwner[]> {
  const safeTerm = queryStr.replace(/[^\w\s-]/g, " ").trim();
  if (!safeTerm) return [];
  const ftsQuery = safeTerm
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => `"${w}"*`)
    .join(" AND ");

  return queryMany<ProjectWithOwner>(
    db,
    `SELECT p.*, u.username AS owner_username, u.display_name AS owner_display_name
     FROM projects_fts f
     JOIN projects p ON p.id = f.project_id
     JOIN users u ON u.id = p.owner_user_id
     WHERE projects_fts MATCH ?
       AND p.visibility = 'public'
       AND p.status = 'published'
       AND p.deleted_at IS NULL
     ORDER BY bm25(projects_fts), p.rank_score DESC
     LIMIT ?`,
    [ftsQuery, limit]
  );
}

export async function recordDonationClick(
  db: D1Database,
  input: { id: string; projectId: string; userId: string | null; ipHash: string; now: string }
): Promise<void> {
  await executeStmt(
    db,
    `INSERT INTO donation_clicks (id, project_id, user_id, ip_hash, created_at)
     VALUES (?, ?, ?, ?, ?)`,
    [input.id, input.projectId, input.userId, input.ipHash, input.now]
  );
}

export async function recordProjectViewAndDailyRollup(
  db: D1Database,
  input: {
    viewId: string;
    projectId: string;
    viewerHash: string;
    dayUtc: string;
    now: string;
  }
): Promise<void> {
  await runBatch(db, [
    prep(
      db,
      `INSERT INTO project_views (id, project_id, viewer_hash, created_at)
       VALUES (?, ?, ?, ?)`,
      [input.viewId, input.projectId, input.viewerHash, input.now]
    ),
    prep(db, `UPDATE projects SET view_count = view_count + 1 WHERE id = ?`, [input.projectId]),
    prep(
      db,
      `INSERT INTO project_views_daily (project_id, day_utc, views, unique_viewers)
       VALUES (?, ?, 1, 1)
       ON CONFLICT(project_id, day_utc) DO UPDATE SET
         views = views + 1,
         unique_viewers = unique_viewers + 1`,
      [input.projectId, input.dayUtc]
    )
  ]);
}
