import { Queue, Worker } from "bullmq";
import { Redis } from "ioredis";
import { eq } from "drizzle-orm";
import { chromium } from "playwright";
import { ConfluenceJob, FigmaCompareJob, IngestJob, JiraExportJob, JiraFindingsJob, PlanJob, QUEUES, SanityCompileJob, SanityRunJob, SiteCheckJob, TrackJob } from "@mattertest/core";
import { claudeModel, confluenceConfigFromEnv, embedderFromEnv, jiraConfigFromEnv } from "@mattertest/agent";
import { capturePageText, runSiteCheck, wcagTagsForTarget, type SiteCheckStep } from "@mattertest/checks";
import { authProfiles, createDb, decryptSecret, environments, runs, sources, tasks } from "@mattertest/db";
import { dbBaselineStore } from "./baselines";
import { persistSiteCheck } from "./persist";
import { progress, runConfluence, runIngest, runPlan, runTrack, type AgentDeps } from "./agent";
import { runJiraExport, runJiraFindingsExport } from "./jira";
import { projectEffective, runSanityCompile, runSanityRun } from "./sanity";
import { runFigmaCompare } from "./figma-compare";

const db = createDb();
// Workers need maxRetriesPerRequest: null for blocking commands.
const connection = new Redis(process.env.REDIS_URL ?? "redis://localhost:6379", { maxRetriesPerRequest: null });
const browser = await chromium.launch();

const siteCheckWorker = new Worker(
  QUEUES.siteCheck,
  async (job) => {
    const data = SiteCheckJob.parse(job.data);
    await db.update(runs).set({ status: "running", startedAt: new Date() }).where(eq(runs.id, data.runId));
    await db.update(tasks).set({ status: "running" }).where(eq(tasks.id, data.taskId));
    // Progress for the bar on the project page: in order, and at most about once a second unless the step changes.
    let saving: Promise<unknown> = Promise.resolve();
    let lastAt = 0;
    let lastStep = "";
    const report = (s: SiteCheckStep, force = false) => {
      const kind = s.label.split(":")[0]!;
      if (!force && kind === lastStep && Date.now() - lastAt < 1000) return;
      lastAt = Date.now();
      lastStep = kind;
      saving = saving.then(() => progress(db, data.runId, s)).catch(() => undefined);
    };
    // Load the environment's saved session when the run asked to crawl signed in.
    let storageState: import("playwright").BrowserContextOptions["storageState"];
    if (data.loggedIn) {
      const [env] = await db.select({ authProfileId: environments.authProfileId }).from(environments).where(eq(environments.id, data.environmentId));
      if (env?.authProfileId) {
        const [ap] = await db.select().from(authProfiles).where(eq(authProfiles.id, env.authProfileId));
        if (ap?.sessionCipher) {
          try { storageState = JSON.parse(decryptSecret(ap.sessionCipher)); }
          catch (e) { void job.log(`auth session unavailable, crawling logged out: ${(e as Error).message}`); }
        }
      }
    }
    const [tk] = await db.select({ projectId: tasks.projectId }).from(tasks).where(eq(tasks.id, data.taskId));
    const cfg = await projectEffective(db, tk!.projectId);
    try {
      const result = await runSiteCheck(browser, {
        baseUrl: data.baseUrl,
        categories: data.categories,
        maxPages: data.maxPages,
        addedPages: data.addedPages,
        storageState,
        concurrency: cfg.crawlConcurrency,
        delayMs: cfg.crawlDelayMs,
        userAgent: cfg.crawlUserAgent || process.env.CRAWL_USER_AGENT,
        wcagTags: wcagTagsForTarget(cfg.wcagTarget),
        visual: { store: dbBaselineStore(db, data.environmentId, data.runId) },
        onProgress: (msg) => void job.log(msg),
        onStep: (s) => report(s),
      });
      report({ label: "Saving the results", done: 0.98, total: 1, stepWeight: 0.02, expectSec: 5 }, true);
      await saving;
      await persistSiteCheck(db, data.runId, result);
      await db.update(tasks).set({ status: "done" }).where(eq(tasks.id, data.taskId));
      return { pages: result.pages.length, findings: result.findings.length };
    } catch (e) {
      await saving;
      await db.update(runs).set({ status: "failed", finishedAt: new Date(), summary: { error: (e as Error).message } }).where(eq(runs.id, data.runId));
      await db.update(tasks).set({ status: "failed" }).where(eq(tasks.id, data.taskId));
      throw e;
    }
  },
  { connection, concurrency: 1 },
);

siteCheckWorker.on("completed", (job, r) => console.log(`[site-check] ${job.id} done`, r));
siteCheckWorker.on("failed", (job, err) => console.error(`[site-check] ${job?.id} failed`, err.message));
/* Agent jobs: ingest a source, then draft a plan. One at a time, so a big document doesn't run two model calls at once. */
const agentQueue = new Queue(QUEUES.agent, { connection, defaultJobOptions: { attempts: 1, removeOnComplete: 500, removeOnFail: 500 } });
const sanityQueue = new Queue(QUEUES.sanity, { connection, defaultJobOptions: { attempts: 1, removeOnComplete: 500, removeOnFail: 500 } });
const embedder = embedderFromEnv();
const confluence = confluenceConfigFromEnv();
const agentDeps = (log: (m: string) => void): AgentDeps => ({
  model: claudeModel(),
  embedder,
  confluence,
  log,
  queuePlan: async (job) => void (await agentQueue.add("plan", job)),
  queueTrack: async (job) => void (await agentQueue.add("track", job)),
});

const agentWorker = new Worker(
  QUEUES.agent,
  async (job) => {
    let deps = agentDeps((m) => void job.log(m));
    // Apply the project's effective settings: gate embeddings and pick the extract/plan models.
    let projectId: string | null = null;
    if (job.name === "ingest") { const [src] = await db.select({ projectId: sources.projectId }).from(sources).where(eq(sources.id, IngestJob.parse(job.data).sourceId)); projectId = src?.projectId ?? null; }
    else if (job.name === "plan") projectId = PlanJob.parse(job.data).projectId;
    else if (job.name === "confluence") projectId = ConfluenceJob.parse(job.data).projectId;
    else if (job.name === "track") projectId = TrackJob.parse(job.data).projectId;
    if (projectId) {
      const cfg = await projectEffective(db, projectId);
      deps = { ...deps, embedder: cfg.embeddingsEnabled ? deps.embedder : null, models: { extract: cfg.extractModel, plan: cfg.planModel } };
    }
    if (job.name === "ingest") return runIngest(db, IngestJob.parse(job.data), deps);
    if (job.name === "plan") return runPlan(db, PlanJob.parse(job.data), deps);
    if (job.name === "confluence") return runConfluence(db, ConfluenceJob.parse(job.data), deps);
    if (job.name === "track") return runTrack(db, TrackJob.parse(job.data), deps);
    throw new Error(`Unknown agent job ${job.name}`);
  },
  { connection, concurrency: 1 },
);
agentWorker.on("completed", (job) => console.log(`[agent] ${job.name} ${job.id} done`));
agentWorker.on("failed", (job, err) => console.error(`[agent] ${job?.name} ${job?.id} failed`, err.message));

/* Jira exports: their own queue, so sending a plan doesn't wait behind a Claude draft. No model calls, no cost. */
const jira = jiraConfigFromEnv();
const jiraWorker = new Worker(
  QUEUES.jira,
  async (job) => {
    if (job.name === "export") return runJiraExport(db, JiraExportJob.parse(job.data), { jira, log: (m) => void job.log(m) });
    if (job.name === "findings") return runJiraFindingsExport(db, JiraFindingsJob.parse(job.data), { jira, log: (m) => void job.log(m), appUrl: process.env.APP_URL });
    throw new Error(`Unknown Jira job ${job.name}`);
  },
  { connection, concurrency: 1 },
);
jiraWorker.on("completed", (job) => console.log(`[jira] ${job.name} ${job.id} done`));
jiraWorker.on("failed", (job, err) => console.error(`[jira] ${job?.name} ${job?.id} failed`, err.message));

const sanityWorker = new Worker(
  QUEUES.sanity,
  async (job) => {
    if (job.name === "compile") return runSanityCompile(db, SanityCompileJob.parse(job.data), { model: claudeModel(), log: (m) => void job.log(m), queueRun: async (j) => void (await sanityQueue.add("run", j)) });
    if (job.name === "run") return runSanityRun(db, SanityRunJob.parse(job.data), { browser, log: (m) => void job.log(m) });
    if (job.name === "figma-compare") return runFigmaCompare(db, FigmaCompareJob.parse(job.data), { browser, model: claudeModel(), capturePage: (u) => capturePageText(browser, u), log: (m) => void job.log(m) });
    throw new Error(`Unknown sanity job ${job.name}`);
  },
  { connection, concurrency: 1 },
);
sanityWorker.on("completed", (job) => console.log(`[sanity] ${job.name} ${job.id} done`));
sanityWorker.on("failed", (job, err) => console.error(`[sanity] ${job?.name} ${job?.id} failed`, err.message));
if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) console.warn("[agent] ANTHROPIC_API_KEY is not set: ingest and plan jobs will fail until it is.");
console.log(
  "worker ready: listening on",
  QUEUES.siteCheck,
  "and",
  QUEUES.agent,
  embedder ? `(embeddings: ${embedder.name})` : "(embeddings off)",
  confluence ? `(Confluence: ${confluence.origin})` : "(Confluence not set up)",
  jira ? `(Jira: ${jira.origin})` : "(Jira not set up)",
);

const shutdown = async () => {
  await siteCheckWorker.close();
  await agentWorker.close();
  await jiraWorker.close();
  await agentQueue.close();
  await browser.close();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
