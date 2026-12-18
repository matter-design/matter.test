// Adds projects.settings (per-project overrides of app settings). Idempotent. Run on the Mac.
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
await c.query(`ALTER TABLE projects ADD COLUMN IF NOT EXISTS settings jsonb NOT NULL DEFAULT '{}'::jsonb;`);
console.log("ok: projects.settings ensured");
await c.end();
