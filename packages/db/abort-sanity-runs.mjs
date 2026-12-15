// Mark every sanity_flow_run still "running" as aborted. Safe to re-run.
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
  const { rowCount } = await pool.query(`UPDATE "sanity_flow_runs" SET status='aborted', progress=NULL, finished_at=now() WHERE status='running';`);
  console.log(`Aborted ${rowCount} stuck run(s).`);
} finally { await pool.end(); }
