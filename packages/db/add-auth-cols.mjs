// One-off, idempotent: add the auth-session columns to auth_profiles. Safe to re-run.
import pg from "pg";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
function url() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  for (const f of ["apps/web/.env.local", ".env"]) {
    try { const m = readFileSync(join(root, f), "utf8").match(/^DATABASE_URL=(.+)$/m); if (m) return m[1].trim().replace(/^["']|["']$/g, ""); } catch {}
  }
  throw new Error("DATABASE_URL not found");
}
const pool = new pg.Pool({ connectionString: url() });
try {
  await pool.query(`ALTER TABLE "auth_profiles" ADD COLUMN IF NOT EXISTS "label" text;`);
  await pool.query(`ALTER TABLE "auth_profiles" ADD COLUMN IF NOT EXISTS "session_cipher" text;`);
  await pool.query(`ALTER TABLE "auth_profiles" ADD COLUMN IF NOT EXISTS "captured_at" timestamp with time zone;`);
  const { rows } = await pool.query(`select column_name from information_schema.columns where table_name='auth_profiles' and column_name in ('label','session_cipher','captured_at');`);
  console.log(rows.length === 3 ? "OK: auth_profiles columns present." : `INCOMPLETE: only ${rows.map(r=>r.column_name).join(", ")}`);
} finally { await pool.end(); }
