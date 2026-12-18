// Diagnose the figma-compare path (depth-1 metadata + rendered image). Run on the Mac host:
//   node packages/agent/check-figma.mjs "<figma design url>"
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
function tokenFromEnv() {
  if (process.env.FIGMA_TOKEN) return process.env.FIGMA_TOKEN;
  for (const f of ["apps/web/.env.local", ".env"]) {
    try { const m = readFileSync(join(root, f), "utf8").match(/^FIGMA_TOKEN=(.*)$/m); if (m) return m[1].trim().replace(/^["']|["']$/g, ""); } catch {}
  }
  return null;
}
const url = process.argv[2];
if (!url) { console.log('Pass the Figma URL, e.g. node packages/agent/check-figma.mjs "https://www.figma.com/design/KEY/Name?node-id=27875-14248"'); process.exit(1); }
const tok = tokenFromEnv();
console.log("FIGMA_TOKEN:", tok ? `present (figd_… ${tok.length} chars)` : "MISSING");
const u = new URL(url);
const parts = u.pathname.split("/").filter(Boolean);
let fileKey = parts[1] ?? "";
const branchAt = parts.indexOf("branch"); if (branchAt !== -1 && parts[branchAt + 1]) fileKey = parts[branchAt + 1];
const nodeId = (u.searchParams.get("node-id") || "").replace(/-/g, ":");
console.log("fileKey:", fileKey, " nodeId:", nodeId || "(none)");
if (!tok || !nodeId) process.exit(1);
const H = { "X-Figma-Token": tok };
try {
  // 1) depth-1 metadata (tiny) — confirms access + node name, exactly what the worker reads.
  const meta = await fetch(`https://api.figma.com/v1/files/${fileKey}/nodes?ids=${encodeURIComponent(nodeId)}&depth=1`, { headers: H });
  console.log("metadata: HTTP", meta.status);
  if (!meta.ok) { console.log("  body:", (await meta.text()).slice(0, 200)); process.exit(0); }
  const mj = await meta.json();
  const doc = mj.nodes?.[nodeId]?.document;
  console.log(doc ? `  ✓ node "${doc.name}" (type ${doc.type})` : "  ⚠ node id not found in this file — check the node-id in the URL");
  if (!doc) process.exit(0);
  // 2) render + auto-fit under 5MB, exactly like the worker: PNG@1 → JPG downscaled.
  const MAX = 5_000_000, TARGET = 4_500_000;
  async function render(scale, format) {
    const r = await fetch(`https://api.figma.com/v1/images/${fileKey}?ids=${encodeURIComponent(nodeId)}&format=${format}&scale=${scale}`, { headers: H });
    const rj = await r.json();
    const img = rj.images?.[nodeId];
    if (rj.err || !img) throw new Error(rj.err || "no image url returned");
    const bytes = (await (await fetch(img)).arrayBuffer()).byteLength;
    return bytes;
  }
  const attempts = [{ scale: 1, format: "png" }];
  let fit = null;
  for (let i = 0; i < 3; i++) {
    const a = attempts[i]; if (!a) break;
    const bytes = await render(a.scale, a.format);
    console.log(`render: ${a.format}@${a.scale}x → ${(bytes/1e6).toFixed(2)} MB`);
    if (bytes <= MAX) { fit = { ...a, bytes }; break; }
    const next = Math.max(0.2, Math.min(0.9, a.scale * Math.sqrt(TARGET / bytes)));
    attempts.push({ scale: Number(next.toFixed(3)), format: "jpg" });
  }
  if (fit) console.log(`\n✓ Ready for figma-compare — will send ${fit.format}@${fit.scale}x (${(fit.bytes/1e6).toFixed(2)} MB).` + (fit.scale < 1 ? " Downscaled, so small text may blur; a single frame is sharper." : ""));
  else console.log("\n⚠ Still over 5MB after downscaling — compare a single frame instead of this whole section/page.");
} catch (e) {
  console.log("failed:", e.name, e.cause?.code ?? e.message);
}
