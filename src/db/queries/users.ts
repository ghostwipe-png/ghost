import type { D1Database } from "@cloudflare/workers-types";
import type { PublicUser, UserRecord, UserRole } from "../../types/models";
import { executeStmt, queryMany, queryOne } from "../client";

export function toPublicUser(u: UserRecord): PublicUser {
  return {
    id: u.id,
    username: u.username,
    display_name: u.display_name,
    bio: u.bio,
    avatar_url: u.avatar_url,
    website: u.website,
    location: u.location,
    role: u.role,
    reputation: u.reputation,
    created_at: u.created_at
  };
}

export async function findUserByEmail(db: D1Database, email: string): Promise<UserRecord | null> {
  return queryOne<UserRecord>(
    db,
    "SELECT * FROM users WHERE lower(email) = lower(?) AND deleted_at IS NULL",
    [email.trim()]
  );
}

export async function findUserByUsername(
  db: D1Database,
  username: string
): Promise<UserRecord | null> {
  return queryOne<UserRecord>(
    db,
    "SELECT * FROM users WHERE lower(username) = lower(?) AND deleted_at IS NULL",
    [username.trim()]
  );
}

export async function findUserById(db: D1Database, id: string): Promise<UserRecord | null> {
  return queryOne<UserRecord>(db, "SELECT * FROM users WHERE id = ? AND deleted_at IS NULL", [id]);
}

export async function createUser(
  db: D1Database,
  input: {
    id: string;
    username: string;
    email: string;
    passwordHash: string;
    displayName: string;
    role?: UserRole;
    now: string;
  }
): Promise<void> {
  await executeStmt(
    db,
    `INSERT INTO users (
      id, username, email, password_hash, display_name, role, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.id,
      input.username.toLowerCase(),
      input.email.toLowerCase(),
      input.passwordHash,
      input.displayName,
      input.role ?? "user",
      input.now,
      input.now
    ]
  );
}

export async function markEmailVerified(
  db: D1Database,
  userId: string,
  now: string
): Promise<void> {
  await executeStmt(db, "UPDATE users SET email_verified_at = ?, updated_at = ? WHERE id = ?", [
    now,
    now,
    userId
  ]);
}

export async function updatePasswordHash(
  db: D1Database,
  userId: string,
  passwordHash: string,
  now: string
): Promise<void> {
  await executeStmt(db, "UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?", [
    passwordHash,
    now,
    userId
  ]);
}

export async function updateUserProfile(
  db: D1Database,
  userId: string,
  input: {
    displayName: string;
    bio: string;
    website: string | null;
    location: string | null;
    avatarUrl: string | null;
    now: string;
  }
): Promise<void> {
  await executeStmt(
    db,
    `UPDATE users
     SET display_name = ?, bio = ?, website = ?, location = ?, avatar_url = ?, updated_at = ?
     WHERE id = ? AND deleted_at IS NULL`,
    [
      input.displayName,
      input.bio,
      input.website,
      input.location,
      input.avatarUrl,
      input.now,
      userId
    ]
  );
}

export async function softDeleteUser(db: D1Database, userId: string, now: string): Promise<void> {
  await executeStmt(db, "UPDATE users SET deleted_at = ?, updated_at = ? WHERE id = ?", [
    now,
    now,
    userId
  ]);
}

export async function suspendUser(
  db: D1Database,
  userId: string,
  untilIso: string,
  now: string
): Promise<void> {
  await executeStmt(db, "UPDATE users SET suspended_until = ?, updated_at = ? WHERE id = ?", [
    untilIso,
    now,
    userId
  ]);
}

export async function banUser(db: D1Database, userId: string, now: string): Promise<void> {
  await executeStmt(db, "UPDATE users SET banned_at = ?, updated_at = ? WHERE id = ?", [
    now,
    now,
    userId
  ]);
}

export async function listAllActiveUsersForMaintenance(db: D1Database): Promise<UserRecord[]> {
  return queryMany<UserRecord>(db, "SELECT * FROM users WHERE deleted_at IS NULL");
}
