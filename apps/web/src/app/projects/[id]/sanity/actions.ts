"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { environments, sanityFlowRuns, sanityFlows } from "@mattertest/db";
import { SANITY_VIEWPORTS, type SanityViewport } from "@mattertest/core";
import { randomBytes } from "node:crypto";
import { currentUser, requireUser } from "@/lib/auth";
import { db, sanityQueue } from "@/lib/server";

const Uuid = z.string().uuid();
const NAME_MAX = 120;
const SOURCE_MAX = 8000;

/** Queue the compile; if the queue is down, mark the flow failed so the page explains why. */
async function enqueue(flowId: string, requestedBy: string | null) {
  try {
    await sanityQueue().add("compile", { flowId, requestedBy, thenRun: null });
  } catch {
    await db.update(sanityFlows).set({ status: "failed", error: "Could not reach the job queue (is Redis running?)" }).where(eq(sanityFlows.id, flowId));
  }
}

export async function createSanityFlow(projectId: string, formData: FormData): Promise<void> {
  const base = `/projects/${projectId}/sanity/new`;
  const fail = (m: string): never => redirect(`${base}?error=${encodeURIComponent(m)}`);
  const name = String(formData.get("name") ?? "").trim();
  const environmentId = String(formData.get("environmentId") ?? "");
  const source = String(formData.get("source") ?? "").trim();
  if (!name) return fail("Give the flow a name.");
  if (name.length > NAME_MAX) return fail(`Keep the name under ${NAME_MAX} characters.`);
  if (!Uuid.safeParse(environmentId).success) return fail("Pick an environment.");
  if (!source) return fail("Write the steps for the flow.");
  if (source.length > SOURCE_MAX) return fail(`Keep the instructions under ${SOURCE_MAX} characters.`);
  const [env] = await db.select({ id: environments.id }).from(environments).where(and(eq(environments.id, environmentId), eq(environments.projectId, projectId)));
  if (!env) return fail("That environment isn't in this project.");
  const user = await currentUser();
  const [flow] = await db.insert(sanityFlows).values({ projectId, environmentId, name, source, status: "compiling", createdBy: user?.email ?? null }).returning();
  await enqueue(flow!.id, user?.email ?? null);
  revalidatePath(`/projects/${projectId}/sanity`);
  redirect(`/projects/${projectId}/sanity/${flow!.id}`);
}

export async function recompileSanityFlow(projectId: string, flowId: string, formData: FormData): Promise<void> {
  const dest = `/projects/${projectId}/sanity/${flowId}`;
  const source = String(formData.get("source") ?? "").trim();
  if (!source || source.length > SOURCE_MAX) return redirect(`${dest}?error=1`);
  const user = await currentUser();
  await db.update(sanityFlows).set({ source, status: "compiling", error: null, updatedAt: new Date() }).where(eq(sanityFlows.id, flowId));
  await enqueue(flowId, user?.email ?? null);
  revalidatePath(dest);
  redirect(dest);
}

/** Save edited instructions, recompile, and start a run that begins once the compile succeeds ("Save & re-run"). */
export async function recompileAndRunSanityFlow(projectId: string, flowId: string, viewports: SanityViewport[], formData: FormData): Promise<void> {
  const dest = `/projects/${projectId}/sanity/${flowId}`;
  const source = String(formData.get("source") ?? "").trim();
  if (!source || source.length > SOURCE_MAX) return redirect(`${dest}?error=1`);
  const picked = SANITY_VIEWPORTS.filter((v) => viewports.includes(v));
  const runViewports = picked.length ? picked : [...SANITY_VIEWPORTS];
  const user = await currentUser();
  await db.update(sanityFlows).set({ source, status: "compiling", error: null, updatedAt: new Date() }).where(eq(sanityFlows.id, flowId));
  const [run] = await db.insert(sanityFlowRuns).values({ flowId, status: "running", viewports: runViewports, createdBy: user?.email ?? null }).returning();
  try {
    await sanityQueue().add("compile", { flowId, requestedBy: user?.email ?? null, thenRun: { runId: run!.id, viewports: runViewports } });
  } catch {
    await db.update(sanityFlowRuns).set({ status: "error", error: "Could not reach the job queue (is Redis running?)", finishedAt: new Date() }).where(eq(sanityFlowRuns.id, run!.id));
    await db.update(sanityFlows).set({ status: "failed", error: "Could not reach the job queue (is Redis running?)" }).where(eq(sanityFlows.id, flowId));
  }
  revalidatePath(dest);
  redirect(`${dest}/runs/${run!.id}`);
}

export async function runSanityFlowNow(projectId: string, flowId: string, formData: FormData): Promise<void> {
  const dest = `/projects/${projectId}/sanity/${flowId}`;
  const [flow] = await db.select({ status: sanityFlows.status }).from(sanityFlows).where(eq(sanityFlows.id, flowId));
  if (!flow || flow.status !== "ready") return redirect(`${dest}?error=${encodeURIComponent("Compile the flow before running it.")}`);
  const picked = formData.getAll("viewports").map(String).filter((x): x is SanityViewport => (SANITY_VIEWPORTS as readonly string[]).includes(x));
  if (!picked.length) return redirect(`${dest}?error=${encodeURIComponent("Pick at least one device to run on.")}`);
  const viewports = SANITY_VIEWPORTS.filter((v) => picked.includes(v)); // keep canonical order
  const user = await currentUser();
  const [run] = await db.insert(sanityFlowRuns).values({ flowId, status: "running", viewports, createdBy: user?.email ?? null }).returning();
  try {
    await sanityQueue().add("run", { flowId, runId: run!.id, viewports, requestedBy: user?.email ?? null });
  } catch {
    await db.update(sanityFlowRuns).set({ status: "error", error: "Could not reach the job queue (is Redis running?)", finishedAt: new Date() }).where(eq(sanityFlowRuns.id, run!.id));
  }
  revalidatePath(dest);
  redirect(`${dest}/runs/${run!.id}`);
}

export async function createSanityRunShareLink(projectId: string, flowId: string, runId: string): Promise<void> {
  await requireUser();
  const token = randomBytes(18).toString("base64url");
  await db.update(sanityFlowRuns).set({ shareToken: token }).where(eq(sanityFlowRuns.id, runId));
  const dest = `/projects/${projectId}/sanity/${flowId}/runs/${runId}/report`;
  revalidatePath(dest);
  redirect(dest);
}

export async function revokeSanityRunShareLink(projectId: string, flowId: string, runId: string): Promise<void> {
  await requireUser();
  await db.update(sanityFlowRuns).set({ shareToken: null }).where(eq(sanityFlowRuns.id, runId));
  const dest = `/projects/${projectId}/sanity/${flowId}/runs/${runId}/report`;
  revalidatePath(dest);
  redirect(dest);
}

const NOTES_MAX = 6000;
/** Save tester notes / client questions on a run; used by the report. */
export async function saveSanityRunNotes(projectId: string, flowId: string, runId: string, formData: FormData): Promise<void> {
  const notes = String(formData.get("notes") ?? "").slice(0, NOTES_MAX);
  await db.update(sanityFlowRuns).set({ notes: notes || null }).where(eq(sanityFlowRuns.id, runId));
  const dest = `/projects/${projectId}/sanity/${flowId}/runs/${runId}/report`;
  revalidatePath(dest);
  redirect(dest);
}

export async function abortSanityRun(projectId: string, flowId: string, runId: string): Promise<void> {
  await db.update(sanityFlowRuns).set({ status: "aborted", progress: null, finishedAt: new Date() }).where(and(eq(sanityFlowRuns.id, runId), eq(sanityFlowRuns.status, "running")));
  const dest = `/projects/${projectId}/sanity/${flowId}/runs/${runId}`;
  revalidatePath(dest);
  redirect(dest);
}
