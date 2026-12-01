import type { D1Database, D1PreparedStatement } from "@cloudflare/workers-types";

export async function runBatch(db: D1Database, statements: D1PreparedStatement[]): Promise<void> {
  if (statements.length === 0) return;
  await db.batch(statements);
}
