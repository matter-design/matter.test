// Read-only: shows what the latest site-check run crawled and tested, for a project matched by name.
// Usage (from repo root):  node packages/db/inspect-run.mjs sketch
import pg from "pg";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
function envUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  for (const f of ["apps/web/.env.local", ".env"]) {
    try {
      const m = readFileSync(join(root, f), "utf8").match(/^DATABASE_URL=(.+)$/m);
      if (m) return m[1].trim().replace(/^["']|["']$/g, "");
    } catch {}
  }
  throw new Error("DATABASE_URL not found");
}

const needle = process.argv[2] || "sketch";
function rank(u) {
  let p; try { p = new URL(u).pathname.toLowerCase(); } catch { return [9, "other"]; }
  if (p === "/" || p === "") return [0, "home"];
  if (/\/(categor(y|ies)|collections?|shop|ranges?)\//.test(p)) return [1, "listing"];
  if (/\/(products?|p|item|sku)\//.test(p)) return [2, "product"];
  if (/\/(cart|basket)/.test(p)) return [3, "cart"];
  if (/\/(checkout)/.test(p)) return [4, "checkout"];
  if (/\/(search)/.test(p)) return [5, "search"];
  if (/\/(account|login|sign-?in|register|my-account)/.test(p)) return [6, "account"];
  if (/\/(contact)/.test(p)) return [7, "contact"];
  if (/\/(blog|news|articles?|stories|journal|posts?)(\/|$)/.test(p)) return [8, "blog"];
  return [9, "other"];
}

const pool = new pg.Pool({ connectionString: envUrl() });
try {
  const { rows: projs } = await pool.query(
    "select p.id, p.name, p.crawl_max_pages from projects p where p.name ilike $1 order by p.created_at desc",
    [`%${needle}%`],
  );
  if (!projs.length) { console.log(`No project matching "${needle}".`); process.exit(0); }
  const proj = projs[0];
  console.log(`Project: ${proj.name}   (crawl_max_pages = ${proj.crawl_max_pages})`);
  if (projs.length > 1) console.log(`(also matched: ${projs.slice(1).map((p) => p.name).join(", ")})`);

  const { rows: runs } = await pool.query(
    `select r.id, r.status, r.created_at, r.summary
       from runs r join tasks t on t.id = r.task_id
      where t.project_id = $1 and t.kind = 'site-check'
      order by r.created_at desc limit 1`,
    [proj.id],
  );
  if (!runs.length) { console.log("No site-check run yet for this project."); process.exit(0); }
  const run = runs[0];
  console.log(`\nLatest run: ${run.created_at.toISOString()}  status=${run.status}  id=${run.id}`);

  const { rows: pages } = await pool.query(
    "select url, template, depth, status from pages where run_id = $1",
    [run.id],
  );
  console.log(`\nCrawled ${pages.length} page(s):`);
  pages
    .map((p) => ({ ...p, r: rank(p.url) }))
    .sort((a, b) => a.r[0] - b.r[0] || a.depth - b.depth || a.url.localeCompare(b.url))
    .forEach((p) => {
      let path; try { path = new URL(p.url).pathname; } catch { path = p.url; }
      console.log(`  [${p.r[1].padEnd(8)}] d${p.depth} ${String(p.status ?? "-").padStart(3)}  ${path}`);
    });

  const s = run.summary || {};
  const kp = s.keyPages || s.tested || null;
  if (Array.isArray(kp)) {
    console.log(`\nKey pages tested (performance / a11y / security / screenshots):`);
    kp.forEach((k) => console.log(`  ${(k.label || k.id || "?").padEnd(18)} ${k.url || "(not found)"}${k.note ? "  — " + k.note : ""}`));
  } else {
    console.log(`\nrun.summary keys: ${Object.keys(s).join(", ") || "(none)"}`);
  }
} finally {
  await pool.end();
}
