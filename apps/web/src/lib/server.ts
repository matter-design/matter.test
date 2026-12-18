import "server-only";
import { Queue } from "bullmq";
import { Redis } from "ioredis";
import { QUEUES, type ConfluenceJob, type FigmaCompareJob, type IngestJob, type JiraExportJob, type JiraFindingsJob, type PlanJob, type SanityCompileJob, type SanityRunJob, type SiteCheckJob, type TrackJob } from "@mattertest/core";
import { createDb, type Db } from "@mattertest/db";

const g = globalThis as unknown as { __db?: Db; __siteCheckQueue?: Queue<SiteCheckJob>; __agentQueue?: Queue<IngestJob | PlanJob | ConfluenceJob | TrackJob>; __jiraQueue?: Queue<JiraExportJob | JiraFindingsJob>; __sanityQueue?: Queue<SanityCompileJob | SanityRunJob | FigmaCompareJob> };

/** One pool and one queue per server process (survives dev hot reloads). */
export const db = (g.__db ??= createDb());

export function siteCheckQueue() {
  return (g.__siteCheckQueue ??= new Queue<SiteCheckJob>(QUEUES.siteCheck, {
    connection: new Redis(process.env.REDIS_URL ?? "redis://localhost:6379", { maxRetriesPerRequest: 3 }),
    defaultJobOptions: { attempts: 1, removeOnComplete: 500, removeOnFail: 500 },
  }));
}

/** Agent jobs: "ingest" (IngestJob), "plan" (PlanJob) and "confluence" (ConfluenceJob). */
export function agentQueue() {
  return (g.__agentQueue ??= new Queue<IngestJob | PlanJob | ConfluenceJob | TrackJob>(QUEUES.agent, {
    connection: new Redis(process.env.REDIS_URL ?? "redis://localhost:6379", { maxRetriesPerRequest: 3 }),
    defaultJobOptions: { attempts: 1, removeOnComplete: 500, removeOnFail: 500 },
  }));
}

/** Jira exports ("export", JiraExportJob): their own queue, so sending a plan doesn't wait behind a draft. */
export function jiraQueue() {
  return (g.__jiraQueue ??= new Queue<JiraExportJob | JiraFindingsJob>(QUEUES.jira, {
    connection: new Redis(process.env.REDIS_URL ?? "redis://localhost:6379", { maxRetriesPerRequest: 3 }),
    defaultJobOptions: { attempts: 1, removeOnComplete: 500, removeOnFail: 500 },
  }));
}

/** Sanity-flow jobs ("compile", SanityCompileJob): compile plain-English flows and (later) run them. */
export function sanityQueue() {
  return (g.__sanityQueue ??= new Queue<SanityCompileJob | SanityRunJob | FigmaCompareJob>(QUEUES.sanity, {
    connection: new Redis(process.env.REDIS_URL ?? "redis://localhost:6379", { maxRetriesPerRequest: 3 }),
    defaultJobOptions: { attempts: 1, removeOnComplete: 500, removeOnFail: 500 },
  }));
}
