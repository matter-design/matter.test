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
  const { rows } = await pool.query(`
    select r.id, r.status, r.error, r.results, r.viewports, f.name, f.steps as flow_steps, e.base_url
    from sanity_flow_runs r join sanity_flows f on f.id = r.flow_id join environments e on e.id = f.environment_id
    order by r.created_at desc limit 1;`);
  if (!rows.length) { console.log("No runs yet."); }
  else {
    const r = rows[0];
    console.log(`flow: ${r.name}`);
    console.log(`base_url: ${r.base_url}`);
    console.log(`run status: ${r.status}${r.error ? "  error: " + r.error : ""}`);
    console.log(`requested viewports: ${JSON.stringify(r.viewports || [])}`);
    console.log(`compiled steps (${(r.flow_steps||[]).length}):`);
    (r.flow_steps || []).forEach((st, i) => console.log(`  [${i}] ${st.action} "${st.target || ""}"${st.value ? " = " + st.value : ""}`));
    for (const v of r.results || []) {
      console.log(`\n[${v.viewport}] ${v.status}${v.error ? "  error: " + v.error : ""}`);
      for (const s of v.steps || []) console.log(`  #${s.index} ${s.action} "${s.target || ""}" -> ${s.status}${s.detail ? "  | " + s.detail : ""}`);
    }
  }
} finally { await pool.end(); }
