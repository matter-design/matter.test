import { readFile } from "node:fs/promises";
import { artefactPath } from "@mattertest/core";
import { currentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Serve stored screenshots and diffs (PNG only) from the artefact folder. */
export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  if (!(await currentUser())) return new Response("Sign in required", { status: 401 });
  const { path } = await params;
  const uri = path.join("/");
  if (!/^(visual|figma)\/[\w./-]+\.(png|jpe?g)$/.test(uri) || uri.includes("..")) return new Response("Not found", { status: 404 });
  try {
    const bytes = await readFile(artefactPath(uri));
    const type = uri.endsWith(".png") ? "image/png" : "image/jpeg";
    return new Response(new Uint8Array(bytes), { headers: { "content-type": type, "cache-control": "private, max-age=3600" } });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
