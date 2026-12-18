import { copyFile, mkdir, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { eq } from "drizzle-orm";
import type { Browser, BrowserContextOptions } from "playwright";
import { compileSanityFlow, type StructuredModel } from "@mattertest/agent";
import { runSanityFlow } from "@mattertest/checks";
import { DEFAULT_APP_SETTINGS, SANITY_VIEWPORTS, artefactPath, effectiveSettings, type AppSettings, type ProjectSettings, type SanityCompileJob, type SanityRunJob, type SanityRunSummary, type SanityStep, type SanityViewportResult } from "@mattertest/core";
import { appSettings, authProfiles, decryptSecret, environments, projects, sanityFlowRuns, sanityFlows, type Db } from "@mattertest/db";

/** The base URL a run uses: the flow's environment URL, else the project's production (then any) environment URL. */
async function resolveBaseUrl(db: Db, projectId: string, envBaseUrl: string | null | undefined): Promise<string> {
  if (envBaseUrl) return envBaseUrl;
  const envs = await db.select({ name: environments.name, baseUrl: environments.baseUrl }).from(environments).where(eq(environments.projectId, projectId));
  return envs.find((e) => e.name === "production" && e.baseUrl)?.baseUrl ?? envs.find((e) => e.baseUrl)?.baseUrl ?? "";
}

export type SanityCompileDeps = { model: StructuredModel; log?: (m: string) => void; queueRun?: (job: SanityRunJob) => Promise<void> };

/** Compile one flow's plain-English source into runnable steps and save them on the flow. Never throws. */
export async function runSanityCompile(db: Db, job: SanityCompileJob, deps: SanityCompileDeps) {
  const log = deps.log ?? (() => {});
  const [flow] = await db.select().from(sanityFlows).where(eq(sanityFlows.id, job.flowId));
  if (!flow) return;
  await db.update(sanityFlows).set({ status: "compiling", error: null }).where(eq(sanityFlows.id, flow.id));
  try {
    const [env] = await db.select().from(environments).where(eq(environments.id, flow.environmentId));
    const [proj] = await db.select().from(projects).where(eq(projects.id, flow.projectId));
    log(`compiling sanity flow "${flow.name}"`);
    const baseUrl = await resolveBaseUrl(db, flow.projectId, env?.baseUrl);
    const out = await compileSanityFlow(deps.model, { source: flow.source, baseUrl, siteName: proj?.name });
    const steps: SanityStep[] = out.steps.map((s) => ({ action: s.action, target: s.target ?? "", ...(s.value ? { value: s.value } : {}), ...(s.note ? { note: s.note } : {}), ...(s.condition ? { condition: s.condition } : {}), ...(s.viewport ? { viewport: s.viewport } : {}) }));
    await db.update(sanityFlows).set({ status: "ready", steps, error: null, updatedAt: new Date() }).where(eq(sanityFlows.id, flow.id));
    log(`compiled ${steps.length} steps`);
    if (job.thenRun && deps.queueRun) {
      await deps.queueRun({ flowId: flow.id, runId: job.thenRun.runId, viewports: job.thenRun.viewports, requestedBy: job.requestedBy });
      log(`queued re-run ${job.thenRun.runId}`);
    }
  } catch (e) {
    await db.update(sanityFlows).set({ status: "failed", error: (e as Error).message, updatedAt: new Date() }).where(eq(sanityFlows.id, flow.id));
    // If a run was waiting on this compile ("Save & re-run"), mark it errored so its page explains why.
    if (job.thenRun) await db.update(sanityFlowRuns).set({ status: "error", error: `Compile failed: ${(e as Error).message}`, finishedAt: new Date() }).where(eq(sanityFlowRuns.id, job.thenRun.runId));
  }
}

export async function projectEffective(db: Db, projectId: string): Promise<AppSettings> {
  const [row] = await db.select().from(appSettings).limit(1);
  const app = { ...DEFAULT_APP_SETTINGS, ...((row?.config as Partial<AppSettings>) ?? {}) };
  const [p] = await db.select({ settings: projects.settings }).from(projects).where(eq(projects.id, projectId));
  return effectiveSettings(app, (p?.settings as ProjectSettings) ?? {});
}

export type SanityRunDeps = { browser: Browser; log?: (m: string) => void };

/** Run a compiled flow on desktop and mobile, saving per-step results and screenshots. Never throws. */
export async function runSanityRun(db: Db, job: SanityRunJob, deps: SanityRunDeps) {
  const log = deps.log ?? (() => {});
  const [flow] = await db.select().from(sanityFlows).where(eq(sanityFlows.id, job.flowId));
  if (!flow) return;
  await db.update(sanityFlowRuns).set({ status: "running" }).where(eq(sanityFlowRuns.id, job.runId));
  try {
    const [env] = await db.select().from(environments).where(eq(environments.id, flow.environmentId));
    const baseUrl = await resolveBaseUrl(db, flow.projectId, env?.baseUrl);
    let storageState: BrowserContextOptions["storageState"];
    if (env?.authProfileId) {
      const [ap] = await db.select().from(authProfiles).where(eq(authProfiles.id, env.authProfileId));
      if (ap?.sessionCipher) { try { storageState = JSON.parse(decryptSecret(ap.sessionCipher)); } catch (e) { log(`auth session unavailable, running logged out: ${(e as Error).message}`); } }
    }
    const cfg = await projectEffective(db, flow.projectId);
    const record = cfg.sanityVideoMode !== "off";
    const results: SanityViewportResult[] = [];
    const vps = job.viewports && job.viewports.length ? job.viewports : SANITY_VIEWPORTS;
    const totalSteps = flow.steps.length * vps.length;
    for (let vi = 0; vi < vps.length; vi++) {
      const viewport = vps[vi]!;
      log(`running "${flow.name}" on ${viewport}`);
      const onShot = async (vp: typeof viewport, i: number, png: Buffer) => {
        const uri = `sanity/${job.runId}/${vp}-${i}.png`;
        await mkdir(dirname(artefactPath(uri)), { recursive: true });
        await writeFile(artefactPath(uri), png);
        return uri;
      };
      const onStep = async (done: number, stepsTotal: number) => {
        const label = `${viewport === "desktop" ? "Desktop" : "Mobile"}: step ${done} of ${stepsTotal}`;
        await db.update(sanityFlowRuns).set({ progress: { label, done: vi * flow.steps.length + done, total: totalSteps } }).where(eq(sanityFlowRuns.id, job.runId));
      };
      const recordVideoDir = artefactPath(`sanity/${job.runId}`);
      if (record) await mkdir(recordVideoDir, { recursive: true });
      const onVideo = async (vp: typeof viewport, srcPath: string) => {
        const uri = `sanity/${job.runId}/${vp}.webm`;
        await rename(srcPath, artefactPath(uri)).catch(async () => { await copyFile(srcPath, artefactPath(uri)); });
        return uri;
      };
      const r = await runSanityFlow(deps.browser, flow.steps, { baseUrl, viewport, storageState, userAgent: cfg.crawlUserAgent || process.env.CRAWL_USER_AGENT, onShot, onStep, videoMode: cfg.sanityVideoMode, stepRetries: cfg.sanityStepRetries, stepTimeoutMs: cfg.sanityStepTimeoutMs, gotoTimeoutMs: cfg.sanityGotoTimeoutMs, ...(record ? { recordVideoDir, onVideo } : {}) });
      results.push({ viewport, status: r.status, steps: r.steps, consoleErrors: r.consoleErrors, ...(r.error ? { error: r.error } : {}), ...(r.video ? { video: r.video } : {}) });
    }
    const devicesTotal = results.length;
    const devicesPassed = results.filter((v) => v.status === "pass").length;
    const summary: SanityRunSummary = { devicesPassed, devicesTotal };
    const status = devicesPassed === devicesTotal ? "passed" : results.every((v) => v.status === "error") ? "error" : "failed";
    await db.update(sanityFlowRuns).set({ status, results, summary, progress: null, finishedAt: new Date() }).where(eq(sanityFlowRuns.id, job.runId));
    log(`done: ${devicesPassed}/${devicesTotal} devices passed`);
  } catch (e) {
    await db.update(sanityFlowRuns).set({ status: "error", error: (e as Error).message, finishedAt: new Date() }).where(eq(sanityFlowRuns.id, job.runId));
  }
}
