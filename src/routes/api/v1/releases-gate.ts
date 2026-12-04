import { Hono } from "hono";
import type { Env } from "../../../env.d";
import { getFeatureFlags } from "../../../config/feature-flags";
import { prep, queryOne } from "../../../db/client";
import { findProjectById } from "../../../db/queries/projects";
import { runBatch } from "../../../db/transactions";
import { randomUuid } from "../../../lib/crypto";
import { forbidden, notFound } from "../../../lib/errors";
import { nowIso } from "../../../lib/time";
import { requireAuth, requireScope, type AuthContext } from "../../../middleware/auth";
import { enqueueWebhookEvent } from "../../../services/webhook-delivery";

interface ExistingReleaseCheckRow {
  id: string;
  version: string;
  created_at: string;
}

const SEMVER_OR_TAG_RX = /^[0-9A-Za-z][0-9A-Za-z._+-]{0,31}$/;

export const releasesGateRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

releasesGateRoutes.post(
  "/:id/releases/gate",
  requireAuth,
  requireScope("projects:write"),
  async (c) => {
    const auth = c.get("auth")!;
    const project = await findProjectById(c.env.DB, c.req.param("id"));
    if (!project) throw notFound("Project not found");

    if (project.owner_user_id !== auth.user.id && auth.user.role !== "admin") {
      throw forbidden("Only the project owner can evaluate or promote a release");
    }

    const body = (await c.req.json().catch(() => null)) as {
      version?: string;
      changelog?: string;
      breaking?: boolean;
      allow_duplicate?: boolean;
      promote?: boolean;
    } | null;

    const candidateVersion =
      typeof body?.version === "string" ? body.version.trim().replace(/^v/i, "") : "";
    const changelog =
      typeof body?.changelog === "string" ? body.changelog.trim().slice(0, 8000) : "";
    const isBreaking = body?.breaking === true;
    const allowDuplicate = body?.allow_duplicate === true;
    const promote = body?.promote === true;

    const checks: Array<{ name: string; passed: boolean; detail: string }> = [];

    const validFormat = Boolean(candidateVersion) && SEMVER_OR_TAG_RX.test(candidateVersion);
    checks.push({
      name: "version_format",
      passed: validFormat,
      detail: validFormat
        ? `Candidate version "${candidateVersion}" matches release tag rules.`
        : "Candidate version is missing or contains invalid characters."
    });

    const isSameAsCurrent = candidateVersion === project.version;
    checks.push({
      name: "not_current_version",
      passed: !isSameAsCurrent,
      detail: isSameAsCurrent
        ? `Matches active project version (${project.version}).`
        : `Differs from active project version (${project.version}).`
    });

    let alreadyRecorded = false;
    if (candidateVersion) {
      const prior = await queryOne<ExistingReleaseCheckRow>(
        c.env.DB,
        `SELECT id, version, created_at
         FROM project_versions
         WHERE project_id = ? AND LOWER(version) = LOWER(?)
         LIMIT 1`,
        [project.id, candidateVersion]
      );
      alreadyRecorded = Boolean(prior);
    }

    const duplicatePassed = !alreadyRecorded || allowDuplicate;
    checks.push({
      name: "unique_release_version",
      passed: duplicatePassed,
      detail: alreadyRecorded
        ? allowDuplicate
          ? "Version already exists in history, explicitly allowed via allow_duplicate."
          : "Version already exists in project_versions history."
        : "Version has not been previously recorded."
    });

    const hasChangelog = changelog.length >= 8;
    checks.push({
      name: "changelog_quality",
      passed: hasChangelog,
      detail: hasChangelog
        ? `Changelog provided (${changelog.length} chars).`
        : "Provide a meaningful changelog (at least 8 characters)."
    });

    const allPassed = checks.every((item) => item.passed);

    if (!allPassed) {
      return c.json(
        {
          gate_passed: false,
          promoted: false,
          breaking: isBreaking,
          project_id: project.id,
          current_version: project.version,
          candidate_version: candidateVersion || null,
          checks
        },
        422
      );
    }

    if (!promote) {
      return c.json(
        {
          gate_passed: true,
          promoted: false,
          breaking: isBreaking,
          project_id: project.id,
          current_version: project.version,
          candidate_version: candidateVersion,
          checks
        },
        200
      );
    }

    const now = nowIso();
    const versionId = randomUuid();
    const formattedChangelog = isBreaking ? `[BREAKING] ${changelog}` : changelog;

    await runBatch(c.env.DB, [
      prep(
        c.env.DB,
        `UPDATE projects
         SET version = ?, updated_at = ?
         WHERE id = ? AND deleted_at IS NULL`,
        [candidateVersion, now, project.id]
      ),
      prep(
        c.env.DB,
        `INSERT INTO project_versions (id, project_id, version, changelog, created_at)
         VALUES (?, ?, ?, ?, ?)`,
        [versionId, project.id, candidateVersion, formattedChangelog, now]
      )
    ]);

    const flags = getFeatureFlags(c.env);
    if (flags.webhooks && project.status === "published") {
      await enqueueWebhookEvent(c.env.DB, c.env.WEBHOOK_QUEUE, {
        ownerUserId: project.owner_user_id,
        eventType: "project.released",
        payload: {
          project_id: project.id,
          slug: project.slug,
          title: project.title,
          previous_version: project.version,
          version: candidateVersion,
          breaking: isBreaking,
          changelog: formattedChangelog
        }
      });
    }

    return c.json(
      {
        gate_passed: true,
        promoted: true,
        breaking: isBreaking,
        release: {
          id: versionId,
          project_id: project.id,
          version: candidateVersion,
          changelog: formattedChangelog,
          created_at: now
        },
        checks
      },
      201
    );
  }
);
