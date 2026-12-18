// Read-only: shows the latest figma-compare (Design QA) run and its design findings. Run on the Mac.
// Usage (from repo root):  node packages/db/inspect-figma-run.mjs [project-name-substring]
import pg from "pg";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
function envUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  for (const f of ["apps/web/.env.local", ".env"]) {
    try { const m = readFileSync(join(root, f), "utf8").match(/^DATABASE_URL=(.+)$/m); if (m) return m[1].trim().replace(/^["']|["']$/g, ""); } catch {}
  }
  throw new Error("DATABASE_URL not found");
}

const needle = process.argv[2];
const pool = new pg.Pool({ connectionString: envUrl() });
try {
  // Latest figma-compare task = kind 'triage' whose params carry a figmaUrl.
  const { rows } = await pool.query(
    `select r.id as run_id, r.status, r.created_at, r.started_at, r.finished_at, r.summary, r.cost_usd,
            t.id as task_id, t.status as task_status, t.title, t.params, p.name as project
       from runs r
       join tasks t on t.id = r.task_id
       join projects p on p.id = t.project_id
      where t.kind = 'triage' and t.params ? 'figmaUrl'
        ${needle ? "and p.name ilike $1" : ""}
      order by r.created_at desc limit 1`,
    needle ? [`%${needle}%`] : [],
  );
  if (!rows.length) { console.log("No figma-compare run found yet."); process.exit(0); }
  const r = rows[0];
  console.log(`Project:  ${r.project}`);
  console.log(`Title:    ${r.title}`);
  console.log(`Figma:    ${r.params.figmaUrl}`);
  console.log(`Page:     ${r.params.pageUrl}`);
  console.log(`Run:      ${r.run_id}`);
  console.log(`Status:   run=${r.status}  task=${r.task_status}  cost=$${r.cost_usd}`);
  console.log(`Created:  ${r.created_at?.toISOString?.() ?? r.created_at}`);
  console.log(`Finished: ${r.finished_at ? (r.finished_at.toISOString?.() ?? r.finished_at) : "(not finished)"}`);
  console.log(`Summary:  ${JSON.stringify(r.summary)}`);

  const { rows: fs } = await pool.query(
    `select rule, severity, title, detail, state from findings
      where last_run_id = $1 and category = 'design' order by severity, rule`,
    [r.run_id],
  );
  console.log(`\nDesign findings on this run: ${fs.length}`);
  for (const f of fs) console.log(`  [${f.severity}] ${f.rule} — ${f.title}${f.detail ? `  (${f.detail})` : ""}`);
  if (r.status === "failed") console.log(`\n⚠ Run failed. Error above in Summary. Common causes: migration not run (design enum), FIGMA_TOKEN not picked up (restart worker), or a Figma URL without node-id.`);
} finally {
  await pool.end();
}
