// One-off, idempotent: create the sanity_flow_runs table. Safe to re-run.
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
  await pool.query(`CREATE TABLE IF NOT EXISTS "sanity_flow_runs" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    "flow_id" uuid NOT NULL REFERENCES "sanity_flows"("id"),
    "status" text NOT NULL DEFAULT 'running',
    "started_at" timestamp with time zone NOT NULL DEFAULT now(),
    "finished_at" timestamp with time zone,
    "results" jsonb NOT NULL DEFAULT '[]'::jsonb,
    "summary" jsonb,
    "error" text,
    "created_by" text,
    "created_at" timestamp with time zone NOT NULL DEFAULT now()
  );`);
  await pool.query(`CREATE INDEX IF NOT EXISTS "sanity_flow_runs_flow_idx" ON "sanity_flow_runs" ("flow_id", "created_at");`);
  await pool.query(`ALTER TABLE "sanity_flow_runs" ADD COLUMN IF NOT EXISTS "progress" jsonb;`);
  const { rows } = await pool.query(`select to_regclass('public.sanity_flow_runs') as t;`);
  console.log(rows[0].t ? "OK: sanity_flow_runs present." : "FAILED: sanity_flow_runs missing.");
} finally { await pool.end(); }
