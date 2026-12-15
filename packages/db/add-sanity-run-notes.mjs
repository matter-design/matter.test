// Adds sanity_flow_runs.notes (tester notes / client questions for the report). Idempotent. Run on the Mac.
import { readFileSync } from "node:fs";
import { Client } from "pg";
function dbUrl() {
  for (const f of ["apps/web/.env.local", ".env"]) {
    try { const m = readFileSync(f, "utf8").match(/^DATABASE_URL=(.*)$/m); if (m) return m[1].trim().replace(/^["']|["']$/g, ""); } catch {}
  }
  return process.env.DATABASE_URL;
}
const c = new Client({ connectionString: dbUrl() });
await c.connect();
await c.query(`ALTER TABLE sanity_flow_runs ADD COLUMN IF NOT EXISTS notes text;`);
console.log("ok: sanity_flow_runs.notes ensured");
await c.end();
