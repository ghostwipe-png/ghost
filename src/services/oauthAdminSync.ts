import { ROOT_SUPER_ADMIN_EMAIL } from "../middleware/adminGuard";

export async function syncGoogleOAuthLogin(
  db: D1Database,
  params: {
    userId: string;
    email: string;
    emailVerified: boolean;
  }
): Promise<{ isSuperAdmin: boolean; role: string }> {
  const normalizedEmail = params.email.trim().toLowerCase();
  const isSuperAdmin = normalizedEmail === ROOT_SUPER_ADMIN_EMAIL && Boolean(params.emailVerified);

  await db
    .prepare(
      `UPDATE users
       SET auth_provider = 'google',
           role = CASE WHEN ? = 1 THEN 'admin' ELSE role END,
           admin_granted_by = CASE WHEN ? = 1 THEN ? ELSE admin_granted_by END,
           email_verified_at = CASE WHEN ? = 1 THEN COALESCE(email_verified_at, datetime('now')) ELSE email_verified_at END,
           updated_at = datetime('now')
       WHERE id = ?`
    )
    .bind(
      isSuperAdmin ? 1 : 0,
      isSuperAdmin ? 1 : 0,
      ROOT_SUPER_ADMIN_EMAIL,
      params.emailVerified ? 1 : 0,
      params.userId
    )
    .run();

  const updated = await db
    .prepare(`SELECT role FROM users WHERE id = ?`)
    .bind(params.userId)
    .first<{ role: string }>();

  return {
    isSuperAdmin,
    role: updated?.role ?? "user"
  };
}
