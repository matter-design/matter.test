import "server-only";
import { and, desc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { DEFAULT_APP_SETTINGS, effectiveSettings, type AppSettings, type CheckCategory, type Platform, type ProjectSettings } from "@mattertest/core";
import { appSettings, authProfiles, checkResults, clients, environments, findings, pages, projects, runs, sanityFlowRuns, sanityFlows, tasks } from "@mattertest/db";
import { db } from "@/lib/server";
import { healthScore, type Health } from "@/lib/health";

const OPEN = ["new", "open"] as const;
const RUNNABLE: CheckCategory[] = ["crawl", "links", "seo", "performance", "accessibility", "security", "platform", "visual"];

export type RunRow = {
  id: string;
  status: string;
  title: string;
  kind: string;
  trigger: string;
  createdAt: Date;
  startedAt: Date | null;
  finishedAt: Date | null;
  summary: Record<string, unknown> | null;
  params: Record<string, unknown>;
  environmentId: string | null;
};

const runColumns = {
  id: runs.id,
  status: runs.status,
  title: tasks.title,
  kind: tasks.kind,
  trigger: tasks.trigger,
  createdAt: runs.createdAt,
  startedAt: runs.startedAt,
  finishedAt: runs.finishedAt,
  summary: runs.summary,
  params: tasks.params,
  environmentId: runs.environmentId,
};

/** The most recent finished site check for a project. Findings remember only their last run, so this is the one the scores describe. */
export async function latestSiteCheck(projectId: string): Promise<RunRow | null> {
  const [row] = await db
    .select(runColumns)
    .from(runs)
    .innerJoin(tasks, eq(tasks.id, runs.taskId))
    .where(and(eq(tasks.projectId, projectId), eq(tasks.kind, "site-check"), eq(runs.status, "done"), isNull(runs.archivedAt)))
    .orderBy(desc(runs.createdAt))
    .limit(1);
  return row ?? null;
}

export function categoriesOf(run: Pick<RunRow, "params">): CheckCategory[] {
  const c = (run.params as { categories?: CheckCategory[] }).categories;
  return c?.length ? c : RUNNABLE;
}

/** Health of a project as of a finished site check. */
export async function healthForRun(projectId: string, run: RunRow): Promise<Health> {
  const open = await db
    .select({ category: findings.category, rule: findings.rule, severity: findings.severity })
    .from(findings)
    .where(and(eq(findings.projectId, projectId), eq(findings.lastRunId, run.id), inArray(findings.state, [...OPEN])));
  const lh = await db
    .select({ value: checkResults.value })
    .from(checkResults)
    .where(and(eq(checkResults.runId, run.id), eq(checkResults.metric, "lighthouse-score")));
  const scores = lh.map((r) => Number((r.value as { value?: number }).value)).filter((n) => Number.isFinite(n));
  return healthScore(open, categoriesOf(run), scores);
}

export type ProjectCard = {
  id: string;
  name: string;
  client: string;
  platform: Platform;
  status: string;
  domain: string | null;
  openFindings: number;
  critical: number;
  high: number;
  health: number | null;
  lastCheck: { status: string; at: Date } | null;
};

export async function listProjects(): Promise<ProjectCard[]> {
  const rows = await db
    .select({
      id: projects.id,
      name: projects.name,
      client: clients.name,
      platform: projects.platform,
      status: projects.status,
      openFindings: sql<number>`(select count(*)::int from ${findings} f where f.project_id = ${projects.id} and f.state in ('new','open') and f.severity <> 'info')`,
      critical: sql<number>`(select count(*)::int from ${findings} f where f.project_id = ${projects.id} and f.state in ('new','open') and f.severity = 'critical')`,
      high: sql<number>`(select count(*)::int from ${findings} f where f.project_id = ${projects.id} and f.state in ('new','open') and f.severity = 'high')`,
      domain: sql<string | null>`(select e.base_url from ${environments} e where e.project_id = ${projects.id} order by (e.name = 'production') desc, e.created_at limit 1)`,
    })
    .from(projects)
    .innerJoin(clients, eq(clients.id, projects.clientId))
    .orderBy(clients.name, projects.name);

  return Promise.all(
    rows.map(async (p) => {
      const [last] = await db
        .select({ status: runs.status, createdAt: runs.createdAt, finishedAt: runs.finishedAt })
        .from(runs)
        .innerJoin(tasks, eq(tasks.id, runs.taskId))
        .where(and(eq(tasks.projectId, p.id), eq(tasks.kind, "site-check")))
        .orderBy(desc(runs.createdAt))
        .limit(1);
      const done = await latestSiteCheck(p.id);
      const health = done ? (await healthForRun(p.id, done)).overall : null;
      return {
        ...p,
        domain: p.domain ? hostOf(p.domain) : null,
        health,
        lastCheck: last ? { status: last.status, at: last.finishedAt ?? last.createdAt } : null,
      };
    }),
  );
}

export type ActivityRow = RunRow & { projectId: string; projectName: string };

export async function recentActivity(limit = 8, projectId?: string): Promise<ActivityRow[]> {
  return db
    .select({ ...runColumns, projectId: projects.id, projectName: projects.name })
    .from(runs)
    .innerJoin(tasks, eq(tasks.id, runs.taskId))
    .innerJoin(projects, eq(projects.id, tasks.projectId))
    .where(and(isNull(runs.archivedAt), projectId ? eq(projects.id, projectId) : undefined))
    .orderBy(desc(runs.createdAt))
    .limit(limit);
}

/** Archived runs for a project, newest archived first, for the "Show archived" toggle. */
export async function archivedActivity(projectId: string, limit = 50): Promise<ActivityRow[]> {
  return db
    .select({ ...runColumns, projectId: projects.id, projectName: projects.name })
    .from(runs)
    .innerJoin(tasks, eq(tasks.id, runs.taskId))
    .innerJoin(projects, eq(projects.id, tasks.projectId))
    .where(and(eq(projects.id, projectId), isNotNull(runs.archivedAt)))
    .orderBy(desc(runs.archivedAt))
    .limit(limit);
}

export async function projectWithClient(id: string) {
  const [row] = await db
    .select({ project: projects, client: clients })
    .from(projects)
    .innerJoin(clients, eq(clients.id, projects.clientId))
    .where(eq(projects.id, id));
  return row ?? null;
}

export function hostOf(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export type ActiveJob = { id: string; projectId: string; projectName: string; title: string; kind: string; status: string; startedAt: Date | null; finishedAt: Date | null; progress: unknown };

/** Jobs queued or running in any project, and ones that finished in the last two minutes (so the sidebar can say so). */
export async function activeJobs(): Promise<ActiveJob[]> {
  return db
    .select({
      id: runs.id,
      projectId: projects.id,
      projectName: projects.name,
      title: tasks.title,
      kind: tasks.kind,
      status: runs.status,
      startedAt: runs.startedAt,
      finishedAt: runs.finishedAt,
      progress: sql<unknown>`${runs.summary}->'progress'`,
    })
    .from(runs)
    .innerJoin(tasks, eq(tasks.id, runs.taskId))
    .innerJoin(projects, eq(projects.id, tasks.projectId))
    .where(sql`${runs.status} in ('queued', 'running') or ${runs.finishedAt} > now() - interval '2 minutes'`)
    .orderBy(runs.createdAt)
    .limit(20);
}

export type CrawledPageRow = { url: string; status: number | null; depth: number; finalUrl: string | null; redirectStatus: number | null };
/** Every page a run's crawl visited, for showing what was checked and for the "add from the last crawl" picker. */
export async function crawledPages(runId: string): Promise<CrawledPageRow[]> {
  const rows = await db
    .select({ url: pages.url, status: pages.status, depth: pages.depth, meta: pages.meta })
    .from(pages)
    .where(eq(pages.runId, runId))
    .orderBy(pages.depth, pages.url);
  return rows.map((r) => {
    const m = (r.meta ?? {}) as { finalUrl?: string; redirectStatus?: number };
    return { url: r.url, status: r.status, depth: r.depth, finalUrl: m.finalUrl ?? null, redirectStatus: m.redirectStatus ?? null };
  });
}

export type EnvAuthRow = { id: string; name: string; capturedAt: Date | null };
/** Each environment of a project with whether it has a saved signed-in session (for the Authentication panel). */
export async function environmentAuth(projectId: string): Promise<EnvAuthRow[]> {
  return db
    .select({ id: environments.id, name: environments.name, capturedAt: authProfiles.capturedAt })
    .from(environments)
    .leftJoin(authProfiles, eq(authProfiles.id, environments.authProfileId))
    .where(eq(environments.projectId, projectId))
    .orderBy(environments.createdAt);
}

export type SanityFlowRow = { id: string; name: string; status: string; stepCount: number; environmentName: string; updatedAt: Date };

/** Flows for a project's sanity-flows list, newest edit first. */
export async function sanityFlowsForProject(projectId: string): Promise<SanityFlowRow[]> {
  return db
    .select({
      id: sanityFlows.id,
      name: sanityFlows.name,
      status: sanityFlows.status,
      updatedAt: sanityFlows.updatedAt,
      environmentName: environments.name,
      stepCount: sql<number>`coalesce(jsonb_array_length(${sanityFlows.steps}), 0)`,
    })
    .from(sanityFlows)
    .innerJoin(environments, eq(environments.id, sanityFlows.environmentId))
    .where(eq(sanityFlows.projectId, projectId))
    .orderBy(desc(sanityFlows.updatedAt));
}

/** One flow with its environment's name and base URL. */
export async function sanityFlow(id: string) {
  const [row] = await db
    .select({ flow: sanityFlows, environmentName: environments.name, baseUrl: environments.baseUrl })
    .from(sanityFlows)
    .innerJoin(environments, eq(environments.id, sanityFlows.environmentId))
    .where(eq(sanityFlows.id, id));
  return row ?? null;
}

/** A project's environments for the flow form, production first. */
export async function projectEnvironments(projectId: string) {
  return db
    .select({ id: environments.id, name: environments.name })
    .from(environments)
    .where(eq(environments.projectId, projectId))
    .orderBy(sql`${environments.name} = 'production' desc`, environments.createdAt);
}

/** One sanity-flow run with its flow name and project (for the results page). */
export async function sanityRun(runId: string) {
  const [row] = await db
    .select({ run: sanityFlowRuns, flowName: sanityFlows.name, flowId: sanityFlows.id, projectId: sanityFlows.projectId })
    .from(sanityFlowRuns)
    .innerJoin(sanityFlows, eq(sanityFlows.id, sanityFlowRuns.flowId))
    .where(eq(sanityFlowRuns.id, runId));
  return row ?? null;
}

export type SanityRunListRow = { id: string; status: string; summary: { devicesPassed: number; devicesTotal: number } | null; createdAt: Date; finishedAt: Date | null };

/** A flow's recent runs, newest first. */
export async function sanityRunsForFlow(flowId: string, limit = 20): Promise<SanityRunListRow[]> {
  return db
    .select({ id: sanityFlowRuns.id, status: sanityFlowRuns.status, summary: sanityFlowRuns.summary, createdAt: sanityFlowRuns.createdAt, finishedAt: sanityFlowRuns.finishedAt })
    .from(sanityFlowRuns)
    .where(eq(sanityFlowRuns.flowId, flowId))
    .orderBy(desc(sanityFlowRuns.createdAt))
    .limit(limit);
}


/** Every sanity flow in a project with its latest run, for the project rollup report. */
export async function sanityFlowsRollup(projectId: string) {
  const flows = await db
    .select({ id: sanityFlows.id, name: sanityFlows.name, status: sanityFlows.status })
    .from(sanityFlows)
    .where(eq(sanityFlows.projectId, projectId))
    .orderBy(sanityFlows.name);
  const rows = [];
  for (const f of flows) {
    const [latest] = await db
      .select({ id: sanityFlowRuns.id, status: sanityFlowRuns.status, summary: sanityFlowRuns.summary, viewports: sanityFlowRuns.viewports, createdAt: sanityFlowRuns.createdAt, finishedAt: sanityFlowRuns.finishedAt })
      .from(sanityFlowRuns)
      .where(eq(sanityFlowRuns.flowId, f.id))
      .orderBy(desc(sanityFlowRuns.createdAt))
      .limit(1);
    rows.push({ ...f, latest: latest ?? null });
  }
  return rows;
}


/** Resolve a public share token to the full report data (no auth — the unguessable token grants read access). */
export async function sanityRunByShareToken(token: string) {
  if (!token) return null;
  const [row] = await db
    .select({ run: sanityFlowRuns, flowName: sanityFlows.name, steps: sanityFlows.steps, projectName: projects.name, clientName: clients.name })
    .from(sanityFlowRuns)
    .innerJoin(sanityFlows, eq(sanityFlows.id, sanityFlowRuns.flowId))
    .innerJoin(projects, eq(projects.id, sanityFlows.projectId))
    .innerJoin(clients, eq(clients.id, projects.clientId))
    .where(eq(sanityFlowRuns.shareToken, token));
  return row ?? null;
}

/** Resolve a share token to its run id, for serving shared screenshots/recordings. */
export async function sanityRunIdByShareToken(token: string): Promise<string | null> {
  if (!token) return null;
  const [row] = await db.select({ id: sanityFlowRuns.id }).from(sanityFlowRuns).where(eq(sanityFlowRuns.shareToken, token));
  return row?.id ?? null;
}


/** Instance-wide settings merged over defaults (missing keys fall back). */
export async function getAppSettings(): Promise<AppSettings> {
  const [row] = await db.select().from(appSettings).limit(1);
  return { ...DEFAULT_APP_SETTINGS, ...((row?.config as Partial<AppSettings>) ?? {}) };
}


/** A project's effective settings (app defaults overlaid with the project's overrides) plus the raw overrides. */
export async function getProjectSettings(projectId: string): Promise<{ effective: AppSettings; overrides: ProjectSettings }> {
  const app = await getAppSettings();
  const [p] = await db.select({ settings: projects.settings }).from(projects).where(eq(projects.id, projectId));
  const overrides = (p?.settings ?? {}) as ProjectSettings;
  return { effective: effectiveSettings(app, overrides), overrides };
}
