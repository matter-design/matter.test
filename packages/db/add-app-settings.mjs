// Creates app_settings (instance-wide config, single row). Idempotent. Run on the Mac.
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
await c.query(`CREATE TABLE IF NOT EXISTS app_settings (id text PRIMARY KEY DEFAULT 'app', config jsonb NOT NULL DEFAULT '{}'::jsonb, updated_at timestamptz NOT NULL DEFAULT now());`);
console.log("ok: app_settings ensured");
await c.end();
