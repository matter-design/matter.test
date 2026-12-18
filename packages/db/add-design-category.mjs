// Adds the "design" value to the check_category enum (for figma-compare findings). Idempotent. Run on the Mac.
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
// ALTER TYPE ... ADD VALUE cannot run inside a transaction; the pg Client is autocommit here.
await c.query(`ALTER TYPE check_category ADD VALUE IF NOT EXISTS 'design';`);
console.log("ok: check_category 'design' ensured");
await c.end();
