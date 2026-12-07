// Read-only: lists the wp.staging-domain-* findings (pages + the offending links) for a project.
// Usage:  node packages/db/inspect-staging.mjs sketch
import pg from "pg";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
function dbUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  for (const f of ["apps/web/.env.local", ".env"]) {
    try { const m = readFileSync(join(root, f), "utf8").match(/^DATABASE_URL=(.+)$/m); if (m) return m[1].trim().replace(/^["']|["']$/g, ""); } catch {}
  }
  throw new Error("DATABASE_URL not found");
}

const needle = process.argv[2] || "sketch";
const pool = new pg.Pool({ connectionString: dbUrl() });
try {
  const { rows: projs } = await pool.query("select id, name from projects where name ilike $1 order by created_at desc", [`%${needle}%`]);
  if (!projs.length) { console.log(`No project matching "${needle}".`); process.exit(0); }
  const proj = projs[0];
  console.log(`Project: ${proj.name}`);

  const { rows } = await pool.query(
    `select rule, severity, title, url, detail, evidence, state
       from findings
      where project_id = $1 and rule like 'wp.staging-domain%'
      order by rule, url`,
    [proj.id],
  );
  if (!rows.length) { console.log("\nNo staging-domain findings recorded for this project."); process.exit(0); }

  const uniq = new Set();
  for (const f of rows) {
    console.log(`\n[${f.severity}] ${f.rule}  (${f.state})`);
    console.log(`  on page: ${f.url}`);
    console.log(`  ${f.title}`);
    const ev = f.evidence || {};
    if (ev.value) { console.log(`  value: ${ev.value}`); uniq.add(String(ev.value)); }
    if (Array.isArray(ev.links)) {
      console.log(`  offending links (${ev.links.length}):`);
      for (const l of ev.links) { console.log(`    - ${l}`); uniq.add(String(l)); }
    }
  }
  console.log(`\n${rows.length} finding(s); ${uniq.size} distinct staging URL(s).`);
} finally {
  await pool.end();
}
