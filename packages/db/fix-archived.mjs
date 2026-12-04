// One-off: add runs.archived_at if the migration didn't create it. Idempotent and safe to re-run.
import pg from "pg";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
function url() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  for (const f of ["apps/web/.env.local", ".env"]) {
    try {
      const m = readFileSync(join(root, f), "utf8").match(/^DATABASE_URL=(.+)$/m);
      if (m) return m[1].trim().replace(/^["']|["']$/g, "");
    } catch {}
  }
  throw new Error("DATABASE_URL not found");
}
const pool = new pg.Pool({ connectionString: url() });
try {
  await pool.query(`ALTER TABLE "runs" ADD COLUMN IF NOT EXISTS "archived_at" timestamp with time zone;`);
  const { rows } = await pool.query(`select column_name from information_schema.columns where table_name='runs' and column_name='archived_at';`);
  console.log(rows.length ? "OK: runs.archived_at exists." : "FAILED: column still missing.");
} finally {
  await pool.end();
}
