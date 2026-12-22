/**
 * figma-compare job: read a Figma design node, capture the live page (with the diff's issues outlined on it),
 * diff design-vs-page with one vision call, and persist the divergences as "design" findings on the run.
 * Runs on the sanity queue (browser + model).
 */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { eq } from "drizzle-orm";
import type { Browser } from "playwright";
import { compareDesignToPage, figmaConfigFromEnv, FIGMA_NOT_SET_UP, parseFigmaRef, readDesignMeta, renderDesignImage, type StructuredModel } from "@mattertest/agent";
import { capturePageForCompare } from "@mattertest/checks";
import { artefactPath, type FigmaCompareJob, type FindingInput } from "@mattertest/core";
import { runs, tasks, type Db } from "@mattertest/db";
import { persistFigmaCompare } from "./persist";

export type FigmaCompareDeps = {
  browser: Browser;
  model: StructuredModel;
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
    const designImage = await renderDesignImage(cfg, ref);

    // Open the page, run the compare on its text + the design image, then outline the located issues on it.
    let result: Awaited<ReturnType<typeof compareDesignToPage>> | undefined;
    const page = await capturePageForCompare(deps.browser, job.pageUrl, {}, async (texts, title) => {
      result = await compareDesignToPage(deps.model, { design, designImage, page: { url: job.pageUrl, title, texts } });
      return result.diff.findings
        .map((f, i) => ({ f, i }))
        .filter(({ f }) => !!f.pageAnchor)
        .map(({ f, i }) => ({ text: f.pageAnchor as string, label: String(i + 1), color: f.severity }));
    });
    if (!result) throw new Error("The design-vs-page comparison did not complete.");
    const { diff, usage } = result;
    log(`compared "${design.name}" against ${job.pageUrl} — ${diff.findings.length} issue(s), ${page.located} outlined`);

    // Save the two reference images: the live page (with issues outlined) and the rendered design.
    const save = async (name: string, buf: Buffer) => {
      const uri = `figma/${job.runId}/${name}`;
      await mkdir(dirname(artefactPath(uri)), { recursive: true });
      await writeFile(artefactPath(uri), buf);
      return uri;
    };
    const designShot = await save(`design.${designImage.format === "jpg" ? "jpg" : "png"}`, Buffer.from(designImage.dataB64, "base64"));
    const pageShot = page.screenshot ? await save("page.png", page.screenshot) : null;

    const findings: FindingInput[] = diff.findings.map((d, i) => ({
      category: "design" as const,
      rule: d.rule,
      severity: d.severity,
      title: d.title,
      url: job.pageUrl,
      detail: d.detail,
      selector: d.selector ?? undefined,
      evidence: { mark: d.pageAnchor ? i + 1 : null, figmaNode: d.figmaNode ?? design.nodeId, figmaFile: design.fileKey, pageAnchor: d.pageAnchor ?? undefined },
    }));

    await persistFigmaCompare(db, job.runId, findings, {
      summary: { figmaFile: design.fileKey, figmaNode: design.nodeId, pageUrl: job.pageUrl, matches: diff.matches, findings: findings.length, designShot, pageShot, outlined: page.located },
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
