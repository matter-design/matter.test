/**
 * figma-compare job: read a Figma design node, capture the live page's text, diff them with one model call,
 * and persist the divergences as "design" findings on the run. Runs on the sanity queue (browser + model).
 */
import { eq } from "drizzle-orm";
import type { Browser } from "playwright";
import {
  compareDesignToPage,
  figmaConfigFromEnv,
  FIGMA_NOT_SET_UP,
  parseFigmaRef,
  readDesignMeta,
  renderDesignImage,
  type PageSummary,
  type StructuredModel,
} from "@mattertest/agent";
import type { FigmaCompareJob, FindingInput } from "@mattertest/core";
import { runs, tasks, type Db } from "@mattertest/db";
import { persistFigmaCompare } from "./persist";

export type FigmaCompareDeps = {
  browser: Browser;
  model: StructuredModel;
  /** Reads the live page's visible text (worker injects the checks capturePageText). */
  capturePage: (url: string) => Promise<PageSummary>;
  log?: (m: string) => void;
};

/** Never throws: failures land on the run so its page can explain them. */
export async function runFigmaCompare(db: Db, job: FigmaCompareJob, deps: FigmaCompareDeps) {
  const log = deps.log ?? (() => {});
  await db.update(runs).set({ status: "running", startedAt: new Date() }).where(eq(runs.id, job.runId));
  await db.update(tasks).set({ status: "running" }).where(eq(tasks.id, job.taskId));
  try {
    const cfg = figmaConfigFromEnv();
    if (!cfg) throw new Error(FIGMA_NOT_SET_UP);

    const ref = parseFigmaRef(job.figmaUrl);
    log(`reading Figma node ${ref.nodeId ?? "(none)"} from file ${ref.fileKey}`);
    const design = await readDesignMeta(cfg, ref);
    const [designImage, page] = await Promise.all([renderDesignImage(cfg, ref), deps.capturePage(job.pageUrl)]);
    log(`comparing "${design.name}" (image ${(designImage.bytes / 1e3).toFixed(0)} KB, ${designImage.format} @${designImage.scale}x) against ${job.pageUrl}`);
    const { diff, usage } = await compareDesignToPage(deps.model, { design, designImage, page });

    const findings: FindingInput[] = diff.findings.map((d) => ({
      category: "design" as const,
      rule: d.rule,
      severity: d.severity,
      title: d.title,
      url: job.pageUrl,
      detail: d.detail,
      selector: d.selector ?? undefined,
      evidence: { figmaNode: d.figmaNode ?? design.nodeId, figmaFile: design.fileKey, design: designImage.url },
    }));

    await persistFigmaCompare(db, job.runId, findings, {
      summary: { figmaFile: design.fileKey, figmaNode: design.nodeId, pageUrl: job.pageUrl, matches: diff.matches, findings: findings.length },
      costUsd: usage.costUsd,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
    });
    await db.update(tasks).set({ status: "done" }).where(eq(tasks.id, job.taskId));
    log(`done: ${findings.length} divergence(s), ${diff.matches} match(es)`);
  } catch (e) {
    await db.update(runs).set({ status: "failed", finishedAt: new Date(), summary: { error: (e as Error).message } }).where(eq(runs.id, job.runId));
    await db.update(tasks).set({ status: "failed" }).where(eq(tasks.id, job.taskId));
    log(`figma-compare failed: ${(e as Error).message}`);
  }
}
