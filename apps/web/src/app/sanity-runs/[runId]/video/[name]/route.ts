import { readFile } from "node:fs/promises";
import { artefactPath } from "@mattertest/core";
import { currentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Serve a viewport screen recording (kept only for failed runs) from the artefact store. */
export async function GET(_req: Request, { params }: { params: Promise<{ runId: string; name: string }> }) {
  if (!(await currentUser())) return new Response("Sign in required", { status: 401 });
  const { runId, name } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(runId) || !/^(desktop|mobile)\.webm$/.test(name)) return new Response("Not found", { status: 404 });
  try {
    const data = await readFile(artefactPath(`sanity/${runId}/${name}`));
    return new Response(new Uint8Array(data), { headers: { "content-type": "video/webm", "cache-control": "private, max-age=3600", "x-content-type-options": "nosniff" } });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
