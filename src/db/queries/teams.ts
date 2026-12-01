import type { D1Database } from "@cloudflare/workers-types";
import { executeStmt, queryMany, queryOne } from "../client";

export interface TeamRow {
  id: string;
  slug: string;
  name: string;
  bio: string;
  created_by: string;
  created_at: string;
}

export interface TeamMemberRow {
  id: string;
  team_id: string;
  user_id: string;
  role: "owner" | "member";
  status: "invited" | "active" | "declined";
  created_at: string;
}

export async function findTeamBySlug(db: D1Database, slug: string): Promise<TeamRow | null> {
  return queryOne<TeamRow>(db, "SELECT * FROM teams WHERE slug = ?", [slug]);
}

export async function listTeamsForUser(db: D1Database, userId: string): Promise<TeamRow[]> {
  return queryMany<TeamRow>(
    db,
    `SELECT t.* FROM teams t
     JOIN team_members m ON m.team_id = t.id
     WHERE m.user_id = ? AND m.status = 'active'`,
    [userId]
  );
}

export async function createTeamWithOwner(
  db: D1Database,
  input: {
    teamId: string;
    memberId: string;
    slug: string;
    name: string;
    bio: string;
    userId: string;
    now: string;
  }
): Promise<void> {
  await executeStmt(
    db,
    "INSERT INTO teams (id, slug, name, bio, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    [input.teamId, input.slug, input.name, input.bio, input.userId, input.now]
  );
  await executeStmt(
    db,
    `INSERT INTO team_members (id, team_id, user_id, role, status, created_at)
     VALUES (?, ?, ?, 'owner', 'active', ?)`,
    [input.memberId, input.teamId, input.userId, input.now]
  );
}

export async function isActiveTeamMember(
  db: D1Database,
  teamId: string,
  userId: string
): Promise<boolean> {
  const row = await queryOne<TeamMemberRow>(
    db,
    "SELECT * FROM team_members WHERE team_id = ? AND user_id = ? AND status = 'active'",
    [teamId, userId]
  );
  return Boolean(row);
}
