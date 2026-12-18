"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { JIRA_KEY_RE, type CheckCategory, type Platform } from "@mattertest/core";
import { MAX_ADDED_PAGES, keyPagePath, type AddedPage } from "@mattertest/core/keys";
import { detectPlatform } from "@mattertest/checks/platform";
import { authProfiles, baselines, clientQuestions, clients, encryptSecret, environments, findings, hasAppSecret, healEvents, planTracks, projects, requirements, runs, sources, tasks, testPlans } from "@mattertest/db";
import { requireUser } from "@/lib/auth";
import { CRAWL_PAGES, ENVIRONMENT_NAMES } from "@/lib/environments";
import { db, jiraQueue, sanityQueue, siteCheckQueue } from "@/lib/server";

/** What "Start check" runs. Stored on the task so the report knows which areas were covered. */
const CATEGORIES: CheckCategory[] = ["crawl", "links", "seo", "security", "accessibility", "performance", "platform", "visual"];
/** Always part of a manual run: cheap, cover every crawled page, and share the one crawl the others reuse. */
const ALWAYS_CATEGORIES: CheckCategory[] = ["crawl", "links", "seo", "platform"];
/** Opt-in per run from the Run modal: the slower, key-page checks. */
const OPTIONAL_CATEGORIES: CheckCategory[] = ["performance", "accessibility", "security", "visual"];

type Env = typeof environments.$inferSelect;

/** A run's title, shown as its label and used as the Jira Epic name when exported: "Site Check: Production: 3 Dec 2026, 2:45 pm". */
function siteCheckTitle(env: Env): string {
  const name = env.name ? env.name[0]!.toUpperCase() + env.name.slice(1) : env.name;
  const when = new Date().toLocaleString("en-AU", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true });
  return `Site Check: ${name}: ${when}`;
}

/** Create a site-check task + run and put it on the queue. If the queue is unreachable the run is marked failed and the error rethrown. */
async function queueSiteCheck(env: Env, maxPages: number, requestedBy: string, title = siteCheckTitle(env), addedPages: AddedPage[] = [], categories: CheckCategory[] = CATEGORIES, loggedIn = false) {
  const [task] = await db
    .insert(tasks)
    .values({ projectId: env.projectId, kind: "site-check", trigger: "manual", title, params: { maxPages, addedPages, categories, perfThrottle: "mobile", requestedBy, loggedIn } })
    .returning();
  const [run] = await db.insert(runs).values({ taskId: task!.id, environmentId: env.id }).returning();
  try {
    await siteCheckQueue().add("site-check", { taskId: task!.id, runId: run!.id, environmentId: env.id, baseUrl: env.baseUrl, categories, maxPages, addedPages, loggedIn });
  } catch (e) {
    const message = "Could not reach the job queue (is Redis running?)";
    await db.update(runs).set({ status: "failed", finishedAt: new Date(), summary: { error: message } }).where(eq(runs.id, run!.id));
    await db.update(tasks).set({ status: "failed" }).where(eq(tasks.id, task!.id));
    throw new Error(message, { cause: e });
  }
  return run!.id;
}

const crawlPages = z.coerce
  .number({ message: "Enter a number of pages" })
  .int("Use a whole number")
  .min(CRAWL_PAGES.min, `At least ${CRAWL_PAGES.min} page`)
  .max(CRAWL_PAGES.max, `At most ${CRAWL_PAGES.max} pages`);

const StartInput = z.object({ environmentId: z.string().uuid() });

/** "Run site check" on the dashboard. Crawls as many pages as the project's "Pages to crawl" setting. */
export async function startSiteCheck(formData: FormData) {
  const user = await requireUser();
  const { environmentId } = StartInput.parse(Object.fromEntries(formData));
  const [row] = await db
    .select({ env: environments, maxPages: projects.crawlMaxPages, addedPages: projects.addedPages })
    .from(environments)
    .innerJoin(projects, eq(projects.id, environments.projectId))
    .where(eq(environments.id, environmentId));
  if (!row) throw new Error("Environment not found");
  const { env, maxPages, addedPages } = row;
  // Always run the cheap, shared checks; add the optional key-page checks the modal ticked.
  const picked = new Set(formData.getAll("checks").filter((v): v is string => typeof v === "string"));
  const categories: CheckCategory[] = [...ALWAYS_CATEGORIES, ...OPTIONAL_CATEGORIES.filter((c) => picked.has(c))];
  const loggedIn = formData.get("crawlAs") === "logged-in";
  await queueSiteCheck(env, maxPages, user.email, undefined, addedPages, categories, loggedIn);
  revalidatePath(`/projects/${env.projectId}`);
  revalidatePath("/");
}

const RunRef = z.object({ runId: z.string().uuid() });

/** Hide a run from the recent list and the scores. Reversible with unarchiveRun. */
export async function archiveRun(formData: FormData) {
  await requireUser();
  const { runId } = RunRef.parse(Object.fromEntries(formData));
  const [r] = await db.select({ projectId: tasks.projectId }).from(runs).innerJoin(tasks, eq(tasks.id, runs.taskId)).where(eq(runs.id, runId));
  await db.update(runs).set({ archivedAt: new Date() }).where(eq(runs.id, runId));
  if (r) revalidatePath(`/projects/${r.projectId}`);
  revalidatePath("/");
}

/** Bring an archived run back into the recent list and the scores. */
export async function unarchiveRun(formData: FormData) {
  await requireUser();
  const { runId } = RunRef.parse(Object.fromEntries(formData));
  const [r] = await db.select({ projectId: tasks.projectId }).from(runs).innerJoin(tasks, eq(tasks.id, runs.taskId)).where(eq(runs.id, runId));
  await db.update(runs).set({ archivedAt: null }).where(eq(runs.id, runId));
  if (r) revalidatePath(`/projects/${r.projectId}`);
  revalidatePath("/");
}

/**
 * Approve the "now" screenshot of a visual change as the new baseline for that page/browser/viewport,
 * and close the finding. The old baseline stays in the table as history.
 */
export type CrawlSettingsState = { error?: string; saved?: boolean; pageErrors?: Record<number, string> };

/** "Pages to crawl", saved as soon as it's changed so the next check always uses what's on screen. */
export async function saveCrawlPages(projectId: string, pages: string): Promise<{ error?: string; saved?: number }> {
  await requireUser();
  const id = z.string().uuid().parse(projectId);
  const parsed = crawlPages.safeParse(pages);
  if (!parsed.success) return { error: parsed.error.issues[0]!.message };
  await db.update(projects).set({ crawlMaxPages: parsed.data }).where(eq(projects.id, id));
  revalidatePath(`/projects/${id}`);
  return { saved: parsed.data };
}

/** Save a project's site check settings: "Pages to crawl" and the pages added under Key pages. */
export async function saveCrawlSettings(_prev: CrawlSettingsState, formData: FormData): Promise<CrawlSettingsState> {
  await requireUser();
  const projectId = z.string().uuid().parse(formData.get("projectId"));
  const parsed = crawlPages.safeParse(formData.get("crawlMaxPages"));
  if (!parsed.success) return { error: parsed.error.issues[0]!.message };
  // Each added page: a label and a path, or a full address (only its path and query are kept, so it works on every
  // environment). Rows left completely empty are dropped; the same address twice is kept once.
  const labels = formData.getAll("pageLabel").map((v) => String(v).trim().slice(0, 100));
  const addresses = formData.getAll("pagePath").map((v) => String(v).trim().slice(0, 2000));
  const addedPages: AddedPage[] = [];
  const pageErrors: Record<number, string> = {};
  addresses.forEach((raw, i) => {
    const label = labels[i] ?? "";
    if (!raw && !label) return;
    const path = keyPagePath(raw);
    if (!path) pageErrors[i] = raw ? "Enter a path like /cart or a full address" : "Enter the page's address";
    else if (!addedPages.some((p) => p.path === path)) addedPages.push({ label: label || path, path });
  });
  if (Object.keys(pageErrors).length) return { pageErrors };
  if (addedPages.length > MAX_ADDED_PAGES) return { error: `Add at most ${MAX_ADDED_PAGES} pages` };
  await db.update(projects).set({ crawlMaxPages: parsed.data, addedPages }).where(eq(projects.id, projectId));
  revalidatePath(`/projects/${projectId}`);
  return { saved: true };
}

export async function acceptVisualChange(formData: FormData) {
  const user = await requireUser();
  const findingId = z.string().uuid().parse(formData.get("findingId"));
  const [f] = await db.select().from(findings).where(eq(findings.id, findingId));
  if (!f || f.rule !== "visual.changed") throw new Error("Not a visual change");
  const ev = (f.evidence ?? {}) as { currentUri?: string; browser?: string; viewport?: string };
  if (!ev.currentUri || !ev.browser || !ev.viewport) throw new Error("Finding has no screenshot to approve");
  const [run] = await db.select({ environmentId: runs.environmentId }).from(runs).where(eq(runs.id, f.lastRunId));
  if (!run?.environmentId) throw new Error("Run has no environment");
  await db.insert(baselines).values({ environmentId: run.environmentId, url: f.url, browser: ev.browser, viewport: ev.viewport, imageUri: ev.currentUri, approvedBy: user.email });
  await db.update(findings).set({ state: "fixed", updatedAt: new Date() }).where(eq(findings.id, f.id));
  revalidatePath(`/projects/${f.projectId}`);
  revalidatePath(`/findings/${f.id}`);
}

const TRIAGE_STATES = ["open", "ignored", "accepted-risk"] as const;

/** Triage on the finding page: reopen, mark as a false positive, or accept the risk. */
export async function setFindingState(formData: FormData) {
  await requireUser();
  const findingId = z.string().uuid().parse(formData.get("findingId"));
  const state = z.enum(TRIAGE_STATES).parse(formData.get("state"));
  const [f] = await db.update(findings).set({ state, updatedAt: new Date() }).where(eq(findings.id, findingId)).returning({ projectId: findings.projectId });
  if (!f) throw new Error("Finding not found");
  revalidatePath(`/findings/${findingId}`);
  revalidatePath(`/projects/${f.projectId}`);
  revalidatePath("/");
}

const httpUrl = (label: string) =>
  z
    .string()
    .trim()
    .url(`Enter the full ${label}, e.g. https://www.example.com.au`)
    .refine((u) => /^https?:\/\//i.test(u), "Use an http(s) address");

const NewProject = z.object({
  name: z.string().trim().min(1, "Project name is required").max(120),
  url: z.preprocess((v) => (typeof v === "string" ? v.trim() : v), z.union([z.literal(""), httpUrl("website address")])),
  environment: z.enum(ENVIRONMENT_NAMES, { message: "Choose an environment" }),
  jiraKey: z
    .string()
    .trim()
    .max(20)
    .regex(/^([A-Z][A-Z0-9_]*)?$/, "Jira keys are capital letters and digits, e.g. NW")
    .default(""),
  slackChannel: z
    .string()
    .trim()
    .max(80)
    .regex(/^(#?[a-z0-9][a-z0-9._-]*)?$/, "Slack channels are lower case, e.g. #qa-northwind")
    .default(""),
  crawlMaxPages: crawlPages.default(CRAWL_PAGES.default),
  platform: z.string().optional(),
  runFirstCheck: z.literal("on").optional(),
});

export type NewProjectState = { error?: string; fields?: Partial<Record<keyof z.infer<typeof NewProject>, string>> };

const slugify = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "client";

/**
 * Set up a project from the dialog: one website URL in one environment, then optionally queue its first site check.
 * The dialog no longer asks for a client; the project's client record is named after the project
 * (reused if one with that name exists) until clients get their own screen.
 */
export async function createProject(_prev: NewProjectState, formData: FormData): Promise<NewProjectState> {
  const user = await requireUser();
  const parsed = NewProject.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const fields: NewProjectState["fields"] = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as keyof NonNullable<NewProjectState["fields"]>;
      fields[key] ??= issue.message;
    }
    return { error: "Check the highlighted fields.", fields };
  }
  const input = parsed.data;
  const platform = PLATFORMS_DETECTABLE.has(input.platform as Platform) ? (input.platform as Platform) : "custom";
  const slug = slugify(input.name);

  const { projectId, env, duplicate } = await db.transaction(async (tx) => {
    const [existing] = await tx.select().from(clients).where(eq(clients.slug, slug));
    const client = existing ?? (await tx.insert(clients).values({ name: input.name, slug }).returning())[0]!;
    const [dupe] = await tx.select({ id: projects.id }).from(projects).where(and(eq(projects.clientId, client.id), eq(projects.name, input.name)));
    if (dupe) return { projectId: dupe.id, env: null, duplicate: true };
    const [project] = await tx
      .insert(projects)
      .values({
        clientId: client.id,
        name: input.name,
        platform,
        status: "onboarding",
        jiraKey: input.jiraKey || null,
        slackChannel: input.slackChannel ? (input.slackChannel.startsWith("#") ? input.slackChannel : `#${input.slackChannel}`) : null,
        crawlMaxPages: input.crawlMaxPages,
      })
      .returning();
    let created: typeof environments.$inferSelect | null = null;
    if (input.url) {
      const [row] = await tx.insert(environments).values({ projectId: project!.id, name: input.environment, baseUrl: new URL(input.url).toString() }).returning();
      created = row ?? null;
    }
    return { projectId: project!.id, env: created, duplicate: false };
  });

  if (duplicate) return { error: `There is already a project called "${input.name}".`, fields: { name: "Choose a different name" } };

  let queued = "";
  if (input.runFirstCheck && env) {
    try {
      await queueSiteCheck(env, input.crawlMaxPages, user.email, siteCheckTitle(env));
    } catch {
      queued = "?queue=failed";
    }
  }
  revalidatePath("/");
  redirect(`/projects/${projectId}${queued}`);
}

const PLATFORMS_DETECTABLE = new Set<Platform>(["bigcommerce", "shopify", "wordpress", "laravel", "nextjs"]);

export type DetectResult = { ok: true; platform: Platform; evidence: string[] } | { ok: false; reason: string };

/**
 * One GET of the website's home page to name the platform while the dialog is open.
 * No crawling, no retries; a failure just means the platform is found on the first check.
 */
export async function detectSitePlatform(url: string): Promise<DetectResult> {
  await requireUser();
  const parsed = httpUrl("address").safeParse(url);
  if (!parsed.success) return { ok: false, reason: "Not a full http(s) address yet" };
  try {
    const res = await fetch(parsed.data, {
      redirect: "follow",
      signal: AbortSignal.timeout(8000),
      headers: { "user-agent": "MatterTest/0.1 (platform detection)", accept: "text/html" },
    });
    const html = (await res.text()).slice(0, 1_500_000);
    const headers: Record<string, string> = {};
    res.headers.forEach((v, k) => (headers[k] = v));
    const signal = detectPlatform(html, headers);
    if (!res.ok && signal.platform === "custom") return { ok: false, reason: `The site answered ${res.status}` };
    return { ok: true, platform: signal.platform, evidence: signal.evidence };
  } catch (e) {
    const timeout = (e as Error).name === "TimeoutError";
    return { ok: false, reason: timeout ? "The site took too long to answer" : "Could not reach the site" };
  }
}


export type DeleteProjectState = { error?: string };

/** Delete a project and everything under it, after typing its name. Irreversible. */
export async function deleteProject(_prev: DeleteProjectState, formData: FormData): Promise<DeleteProjectState> {
  await requireUser();
  const projectId = z.string().uuid().parse(formData.get("projectId"));
  const [project] = await db.select({ name: projects.name }).from(projects).where(eq(projects.id, projectId));
  if (!project) return { error: "Project not found." };
  if (String(formData.get("confirm") ?? "").trim().toLowerCase() !== project.name.toLowerCase())
    return { error: `Type the project's name, “${project.name}”, to delete it.` };

  // Project-level foreign keys don't cascade, so remove children in dependency order in one transaction.
  // (Run, plan and source children cascade in the schema.)
  try {
    await db.transaction(async (tx) => {
      const taskIds = (await tx.select({ id: tasks.id }).from(tasks).where(eq(tasks.projectId, projectId))).map((r) => r.id);
      const runIds = taskIds.length ? (await tx.select({ id: runs.id }).from(runs).where(inArray(runs.taskId, taskIds))).map((r) => r.id) : [];
      const envIds = (await tx.select({ id: environments.id }).from(environments).where(eq(environments.projectId, projectId))).map((r) => r.id);

      if (runIds.length) await tx.delete(healEvents).where(inArray(healEvents.runId, runIds)); // refs runs + testCases
      await tx.delete(findings).where(eq(findings.projectId, projectId)); // refs runs
      if (runIds.length) await tx.delete(runs).where(inArray(runs.id, runIds)); // cascades pages/checkResults/artefacts
      await tx.delete(testPlans).where(eq(testPlans.projectId, projectId)); // cascades userStories/scenarios/testCases/locatorMaps; refs tasks
      await tx.delete(clientQuestions).where(eq(clientQuestions.projectId, projectId));
      await tx.delete(requirements).where(eq(requirements.projectId, projectId));
      await tx.delete(planTracks).where(eq(planTracks.projectId, projectId));
      await tx.delete(sources).where(eq(sources.projectId, projectId)); // cascades sourceChunks
      if (taskIds.length) await tx.delete(tasks).where(inArray(tasks.id, taskIds));
      if (envIds.length) await tx.delete(baselines).where(inArray(baselines.environmentId, envIds));
      await tx.delete(environments).where(eq(environments.projectId, projectId)); // refs authProfiles
      await tx.delete(authProfiles).where(eq(authProfiles.projectId, projectId));
      await tx.delete(projects).where(eq(projects.id, projectId));
    });
  } catch {
    return { error: "Couldn't delete the project. If a check or draft is running, wait for it to finish and try again." };
  }
  revalidatePath("/");
  redirect("/");
}

export type AuthState = { error?: string; ok?: string };

/** Save a pasted Playwright storageState as the environment's signed-in session, encrypted at rest. */
export async function captureSession(_prev: AuthState, formData: FormData): Promise<AuthState> {
  await requireUser();
  const parsed = z.object({ environmentId: z.string().uuid(), storageState: z.string().min(2).max(2_000_000) }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Paste the session JSON for this environment." };
  if (!hasAppSecret()) return { error: "Set APP_SECRET on the server before storing a session." };
  let json: unknown;
  try { json = JSON.parse(parsed.data.storageState); } catch { return { error: "That is not valid JSON." }; }
  if (!json || typeof json !== "object" || !Array.isArray((json as { cookies?: unknown }).cookies)) {
    return { error: 'Expected a Playwright storageState (an object with a "cookies" array).' };
  }
  const cipher = encryptSecret(JSON.stringify(json));
  const [env] = await db.select({ projectId: environments.projectId, authProfileId: environments.authProfileId }).from(environments).where(eq(environments.id, parsed.data.environmentId));
  if (!env) return { error: "Environment not found." };
  if (env.authProfileId) {
    await db.update(authProfiles).set({ type: "storage-state", sessionCipher: cipher, capturedAt: new Date() }).where(eq(authProfiles.id, env.authProfileId));
  } else {
    const [ap] = await db.insert(authProfiles).values({ projectId: env.projectId, type: "storage-state", sessionCipher: cipher, capturedAt: new Date() }).returning();
    await db.update(environments).set({ authProfileId: ap!.id }).where(eq(environments.id, parsed.data.environmentId));
  }
  revalidatePath(`/projects/${env.projectId}`);
  return { ok: "Session saved. New checks can crawl as this user when 'Crawl as: logged in' is chosen." };
}

/** Remove an environment's saved session (and its auth profile). */
export async function clearAuthProfile(formData: FormData) {
  await requireUser();
  const { environmentId } = z.object({ environmentId: z.string().uuid() }).parse(Object.fromEntries(formData));
  const [env] = await db.select({ projectId: environments.projectId, authProfileId: environments.authProfileId }).from(environments).where(eq(environments.id, environmentId));
  if (env?.authProfileId) {
    await db.update(environments).set({ authProfileId: null }).where(eq(environments.id, environmentId));
    await db.delete(authProfiles).where(eq(authProfiles.id, env.authProfileId));
    revalidatePath(`/projects/${env.projectId}`);
  }
}


export type JiraExportResult = { error?: string; ok?: string };

/** Export a site-check run's open findings to Jira: an Epic for the run, a Task per selected category under it. */
export async function exportFindingsToJira(_prev: JiraExportResult, formData: FormData): Promise<JiraExportResult> {
  const user = await requireUser();
  const runId = z.string().uuid().safeParse(formData.get("runId"));
  if (!runId.success) return { error: "Missing run." };
  const [row] = await db
    .select({ projectId: tasks.projectId, jiraKey: projects.jiraKey })
    .from(runs)
    .innerJoin(tasks, eq(tasks.id, runs.taskId))
    .innerJoin(projects, eq(projects.id, tasks.projectId))
    .where(eq(runs.id, runId.data));
  if (!row) return { error: "Run not found." };
  const typed = String(formData.get("jiraProject") ?? "").trim().toUpperCase();
  const jiraProject = typed || row.jiraKey || "";
  if (!JIRA_KEY_RE.test(jiraProject)) return { error: "Enter a valid Jira project key, e.g. SKN." };
  const categories = formData.getAll("categories").filter((v): v is string => typeof v === "string");
  if (!categories.length) return { error: "Select at least one category to export." };
  // Persist the key back to the project when it changed, so it's pre-filled next time.
  if (jiraProject !== row.jiraKey) await db.update(projects).set({ jiraKey: jiraProject }).where(eq(projects.id, row.projectId));
  const [task] = await db
    .insert(tasks)
    .values({ projectId: row.projectId, kind: "export", trigger: "manual", title: `Jira export: ${categories.length} categor${categories.length === 1 ? "y" : "ies"}`, params: { siteRunId: runId.data, jiraProject, categories, requestedBy: user.email } })
    .returning();
  const [run] = await db.insert(runs).values({ taskId: task!.id }).returning();
  try {
    await jiraQueue().add("findings", { taskId: task!.id, runId: run!.id, projectId: row.projectId, siteRunId: runId.data, jiraProject, categories: categories as CheckCategory[], requestedBy: user.email });
  } catch {
    await db.update(runs).set({ status: "failed", finishedAt: new Date(), summary: { error: "Could not reach the job queue (is Redis running?)" } }).where(eq(runs.id, run!.id));
    return { error: "Couldn't reach the job queue (is Redis running?)." };
  }
  revalidatePath(`/projects/${row.projectId}`);
  revalidatePath(`/runs/${runId.data}`);
  return { ok: `Queued an Epic with ${categories.length} Task${categories.length === 1 ? "" : "s"}. It appears under Recent runs.` };
}


const FigmaInput = z.object({
  figmaUrl: z.string().url("Enter a valid Figma URL"),
  pageUrl: z.string().url("Enter a valid page URL"),
  environmentId: z.string().uuid().optional(),
});

/** "Compare design" on the Design QA page: queue a figma-compare against the given page. */
export async function startFigmaCompare(projectId: string, formData: FormData): Promise<void> {
  const user = await requireUser();
  const base = `/projects/${projectId}/design`;
  const fail = (m: string): never => redirect(`${base}?error=${encodeURIComponent(m)}`);
  const envRaw = String(formData.get("environmentId") ?? "").trim();
  const parsed = FigmaInput.safeParse({
    figmaUrl: String(formData.get("figmaUrl") ?? "").trim(),
    pageUrl: String(formData.get("pageUrl") ?? "").trim(),
    environmentId: envRaw || undefined,
  });
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the Figma and page URLs.");
  const { figmaUrl, pageUrl } = parsed.data;

  let environmentId: string | null = null;
  if (parsed.data.environmentId) {
    const [env] = await db.select({ id: environments.id }).from(environments).where(and(eq(environments.id, parsed.data.environmentId), eq(environments.projectId, projectId)));
    if (!env) return fail("That environment isn't in this project.");
    environmentId = env.id;
  }

  const when = new Date().toLocaleString("en-AU", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true });
  const [task] = await db.insert(tasks).values({ projectId, kind: "triage", trigger: "manual", title: `Design compare: ${when}`, params: { figmaUrl, pageUrl, requestedBy: user.email } }).returning();
  const [run] = await db.insert(runs).values({ taskId: task!.id, environmentId }).returning();
  try {
    await sanityQueue().add("figma-compare", { taskId: task!.id, runId: run!.id, environmentId, figmaUrl, pageUrl, requestedBy: user.email });
  } catch {
    const message = "Could not reach the job queue (is Redis running?)";
    await db.update(runs).set({ status: "failed", finishedAt: new Date(), summary: { error: message } }).where(eq(runs.id, run!.id));
    await db.update(tasks).set({ status: "failed" }).where(eq(tasks.id, task!.id));
    return fail(message);
  }
  revalidatePath(base);
  redirect(base);
}
