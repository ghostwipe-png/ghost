import { Hono } from "hono";
import type { Env } from "../../../env.d";
import { queryOne } from "../../../db/client";
import { findProjectById } from "../../../db/queries/projects";
import { notFound } from "../../../lib/errors";
import type { AuthContext } from "../../../middleware/auth";

interface LatestReleaseAttestationRow {
  id: string;
  version: string;
  changelog: string;
  created_at: string;
}

interface MaintainerAttestationRow {
  id: string;
  username: string;
  display_name: string;
  role: string;
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function hmacSha256Hex(secret: string, payload: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(payload));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export const projectAttestationRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

projectAttestationRoutes.get("/:id/attestation.json", async (c) => {
  c.header("Access-Control-Allow-Origin", "*");
  c.header("Cache-Control", "public, max-age=120, stale-while-revalidate=300");

  const project = await findProjectById(c.env.DB, c.req.param("id"));
  if (!project) throw notFound("Project not found");

  const viewer = c.get("auth")?.user;
  const isOwnerOrAdmin = viewer && (viewer.id === project.owner_user_id || viewer.role === "admin");

  if (project.visibility !== "public" || project.status !== "published") {
    if (!isOwnerOrAdmin) throw notFound("Project not found");
  }

  const [maintainer, latestRelease] = await Promise.all([
    queryOne<MaintainerAttestationRow>(
      c.env.DB,
      `SELECT id, username, display_name, role
       FROM users
       WHERE id = ? AND deleted_at IS NULL
       LIMIT 1`,
      [project.owner_user_id]
    ),
    queryOne<LatestReleaseAttestationRow>(
      c.env.DB,
      `SELECT id, version, changelog, created_at
       FROM project_versions
       WHERE project_id = ?
       ORDER BY created_at DESC
       LIMIT 1`,
      [project.id]
    )
  ]);

  const canonicalSubject = JSON.stringify({
    project_id: project.id,
    slug: project.slug,
    title: project.title,
    version: project.version,
    status: project.status,
    visibility: project.visibility,
    repo_url: project.repo_url,
    demo_url: project.demo_url,
    published_at: project.published_at,
    maintainer_id: project.owner_user_id,
    maintainer_username: maintainer?.username ?? null,
    latest_release: latestRelease
      ? {
          id: latestRelease.id,
          version: latestRelease.version,
          created_at: latestRelease.created_at
        }
      : null
  });

  const subjectSha256 = await sha256Hex(canonicalSubject);

  const signingKey =
    (c.env as { SECRET_ENCRYPTION_KEY?: string }).SECRET_ENCRYPTION_KEY ||
    "ghost-default-attestation-key";

  const signature = await hmacSha256Hex(signingKey, `${subjectSha256}`);

  return c.json({
    schema: "ghost.project.attestation/v1",
    attested_at: new Date().toISOString(),
    subject: {
      project_id: project.id,
      slug: project.slug,
      title: project.title,
      version: project.version,
      status: project.status,
      visibility: project.visibility,
      repo_url: project.repo_url,
      demo_url: project.demo_url,
      published_at: project.published_at,
      maintainer: maintainer
        ? {
            id: maintainer.id,
            username: maintainer.username,
            display_name: maintainer.display_name,
            role: maintainer.role
          }
        : null,
      latest_release: latestRelease
    },
    digest: {
      algorithm: "SHA-256",
      canonical_json_sha256: subjectSha256
    },
    signature: {
      algorithm: "HMAC-SHA-256",
      value: signature
    }
  });
});
