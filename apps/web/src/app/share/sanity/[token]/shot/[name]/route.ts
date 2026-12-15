import { readFile } from "node:fs/promises";
import { artefactPath } from "@mattertest/core";
import { sanityRunIdByShareToken } from "@/lib/queries";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(_req: Request, { params }: { params: Promise<{ token: string; name: string }> }) {
  const { token, name } = await params;
  if (!/^(desktop|mobile)-\d{1,3}\.png$/.test(name)) return new Response("Not found", { status: 404 });
  const runId = await sanityRunIdByShareToken(token);
  if (!runId) return new Response("Not found", { status: 404 });
  try {
    const data = await readFile(artefactPath(`sanity/${runId}/${name}`));
    return new Response(new Uint8Array(data), { headers: { "content-type": "image/png", "cache-control": "private, max-age=3600", "x-content-type-options": "nosniff" } });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
