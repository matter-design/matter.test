// One-off, idempotent: create the sanity_flows table. Safe to re-run.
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
  await pool.query(`CREATE TABLE IF NOT EXISTS "sanity_flows" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    "project_id" uuid NOT NULL REFERENCES "projects"("id"),
    "environment_id" uuid NOT NULL REFERENCES "environments"("id"),
    "name" text NOT NULL,
    "source" text NOT NULL DEFAULT '',
    "steps" jsonb NOT NULL DEFAULT '[]'::jsonb,
    "status" text NOT NULL DEFAULT 'draft',
    "error" text,
    "created_by" text,
    "created_at" timestamp with time zone NOT NULL DEFAULT now(),
    "updated_at" timestamp with time zone NOT NULL DEFAULT now()
  );`);
  await pool.query(`CREATE INDEX IF NOT EXISTS "sanity_flows_project_idx" ON "sanity_flows" ("project_id");`);
  const { rows } = await pool.query(`select to_regclass('public.sanity_flows') as t;`);
  console.log(rows[0].t ? "OK: sanity_flows present." : "FAILED: sanity_flows missing.");
} finally { await pool.end(); }
