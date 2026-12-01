import type { D1Database, D1PreparedStatement } from "@cloudflare/workers-types";

export type SqlParam = string | number | boolean | null;

export async function queryOne<T>(
  db: D1Database,
  sql: string,
  params: SqlParam[] = []
): Promise<T | null> {
  const stmt = db.prepare(sql).bind(...params);
  const res = await stmt.first<T>();
  return res ?? null;
}

export async function queryMany<T>(
  db: D1Database,
  sql: string,
  params: SqlParam[] = []
): Promise<T[]> {
  const stmt = db.prepare(sql).bind(...params);
  const res = await stmt.all<T>();
  return res.results ?? [];
}

export async function executeStmt(
  db: D1Database,
  sql: string,
  params: SqlParam[] = []
): Promise<void> {
  await db
    .prepare(sql)
    .bind(...params)
    .run();
}

export function prep(db: D1Database, sql: string, params: SqlParam[] = []): D1PreparedStatement {
  return db.prepare(sql).bind(...params);
}
