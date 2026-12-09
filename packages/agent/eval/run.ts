/**
 * Golden-set eval for the doc-to-tests drafter. Runs the real extract -> (retrieve) -> plan pipeline against the
 * Anthropic API for each case in `cases.ts`, then grades the output with `score.ts`. It costs money and isn't
 * deterministic, so it is NOT part of `pnpm test`; run it by hand before and after a prompt, model, or retrieval
 * change:
 *
 *   pnpm --filter @mattertest/agent eval
 *
 * Needs ANTHROPIC_API_KEY. A case whose sources exceed the retrieval threshold also loads the local embedder
 * (EMBEDDINGS=local, the default) and downloads the embedding model on first use. Exits non-zero if any case
 * fails an invariant or required check. Writes a JSON report under eval/reports/.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { AgentError, NO_USAGE, addUsage, claudeModel, type Usage } from "../src/claude";
import { embedderFromEnv, type Embedder } from "../src/embed";
import { draftPlan, extractRequirements, readSource, type PlanInputChunk, type PlanInputRequirement } from "../src/pipeline";
import { QUERY_PREFIX, RETRIEVAL_DEFAULTS, requirementQueryText, selectPassages } from "../src/retrieval";
import { CASES, fixture, type EvalCase } from "./cases";
import { scoreCase, type CaseScore, type ScoreInput } from "./score";

const key = (n: number) => `REQ-${String(n).padStart(2, "0")}`;

type Retrieval = { retrieved: boolean; passages: number; totalPassages: number; keptChars: number; totalChars: number };
type RunOutcome = ScoreInput & { usage: Usage; models: { extract: string; plan: string }; retrieval: Retrieval };

/** Run the drafter over one case's sources and return what the scorer needs. */
async function runCase(model: ReturnType<typeof claudeModel>, c: EvalCase, embedder: Embedder | null): Promise<RunOutcome> {
  let usage = NO_USAGE;
  let extractModel = "";
  let planModel = "";
  const requirements: PlanInputRequirement[] = [];
  const questions: { question: string; why: string }[] = [];
  const planChunks: (PlanInputChunk & { embedding?: number[] | null })[] = [];
  const extractReport = { unknownRefs: 0, droppedRequirements: 0 };
  let n = 1;

  for (const s of c.sources) {
    const { chunks } = await readSource({ type: s.type, file: fixture(s.fixture) });
    const stored = chunks.map((ch) => ({ ...ch, id: `${s.name}#${ch.position}` }));
    const ex = await extractRequirements(model, { ...c.ctx, planName: c.ctx.planName, focus: c.ctx.focus }, { name: s.name, type: s.type, note: s.note }, stored);
    usage = addUsage(usage, ex.usage);
    extractModel = ex.model;
    extractReport.unknownRefs += ex.report.unknownRefs;
    extractReport.droppedRequirements += ex.report.droppedRequirements;
    for (const r of ex.requirements) requirements.push({ key: key(n++), title: r.title, text: r.text, area: r.area, acceptanceCriteria: r.acceptanceCriteria, sourceChunkIds: r.sourceChunkIds });
    for (const q of ex.questions) questions.push({ question: q.question, why: q.why });
    for (const ch of stored) planChunks.push({ ...ch, sourceName: s.name, sourceType: s.type });
  }

  // Retrieval: for a large enough source set, embed the chunks and each requirement query and keep only the
  // relevant passages — exactly what the worker does. Small sets (and EMBEDDINGS=off) send everything, unchanged.
  const totalChars = planChunks.reduce((t, ch) => t + ch.text.length, 0);
  let shown: PlanInputChunk[] = planChunks;
  let retrieval: Retrieval = { retrieved: false, passages: planChunks.length, totalPassages: planChunks.length, keptChars: totalChars, totalChars };
  const minTrim = c.retrieval?.minCharsToTrim ?? RETRIEVAL_DEFAULTS.minCharsToTrim;
  if (embedder && totalChars > minTrim) {
    const vecs = await embedder.embed(planChunks.map((ch) => (ch.sectionPath ? `${ch.sectionPath}\n${ch.text}` : ch.text)));
    planChunks.forEach((ch, i) => (ch.embedding = vecs[i] ?? null));
    const qv = await embedder.embed(requirements.map((r) => QUERY_PREFIX + requirementQueryText(r)));
    const sel = selectPassages(requirements.map((r) => ({ text: "", sourceChunkIds: r.sourceChunkIds })), qv, planChunks, c.retrieval ?? {});
    shown = sel.chunks;
    retrieval = { retrieved: sel.retrieved, passages: sel.chunks.length, totalPassages: planChunks.length, keptChars: sel.keptChars, totalChars: sel.totalChars };
  }

  const plan = await draftPlan(model, c.ctx, requirements, shown, questions.map((q) => q.question));
  usage = addUsage(usage, plan.usage);
  planModel = plan.model;

  return {
    requirements,
    questions,
    extractReport,
    plan: { gaps: plan.plan.gaps, scenarios: plan.scenarios, stories: plan.stories, report: plan.report },
    usage,
    models: { extract: extractModel, plan: planModel },
    retrieval,
  };
}

const money = (n: number) => `$${n.toFixed(4)}`;
const kc = (n: number) => `${Math.round(n / 1000)}k`;
const mark = (ok: boolean) => (ok ? "✓" : "✗");

async function main() {
  if (!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || process.env.ANTHROPIC_PROFILE)) {
    console.error("No Anthropic credentials. Set ANTHROPIC_API_KEY (the eval calls the real model).");
    process.exit(2);
  }
  const model = claudeModel();
  const embedder = embedderFromEnv();
  const started = new Date();
  const results: { name: string; score: CaseScore; usage: Usage; models: { extract: string; plan: string }; retrieval?: Retrieval; error?: string }[] = [];

  for (const c of CASES) {
    process.stdout.write(`\n── ${c.name}\n`);
    try {
      const out = await runCase(model, c, embedder);
      const score = scoreCase(out, c.expect);
      for (const ch of score.checks) {
        const tag = ch.severity === "soft" ? "soft" : ch.severity === "invariant" ? "inv " : "req ";
        process.stdout.write(`   ${mark(ch.pass)} [${tag}] ${ch.label}${ch.detail ? ` — ${ch.detail}` : ""}\n`);
      }
      const r = out.retrieval;
      const rLine = r.retrieved ? `retrieval ${r.passages}/${r.totalPassages} passages (${kc(r.keptChars)}/${kc(r.totalChars)} chars)` : "no retrieval";
      process.stdout.write(`   score ${Math.round(score.score * 100)}%  ·  ${out.models.extract} → ${out.models.plan}  ·  ${rLine}  ·  ${money(out.usage.costUsd)}  ·  ${score.ok ? "OK" : "FAIL"}\n`);
      results.push({ name: c.name, score, usage: out.usage, models: out.models, retrieval: out.retrieval });
    } catch (e) {
      const msg = e instanceof AgentError || e instanceof Error ? e.message : String(e);
      process.stdout.write(`   ✗ run failed: ${msg}\n`);
      results.push({ name: c.name, score: { checks: [], ok: false, score: 0, failed: [] }, usage: NO_USAGE, models: { extract: "", plan: "" }, error: msg });
    }
  }

  const totalCost = results.reduce((u, r) => addUsage(u, r.usage), NO_USAGE).costUsd;
  const passed = results.filter((r) => r.score.ok).length;
  process.stdout.write(`\n══ ${passed}/${results.length} cases OK  ·  total ${money(totalCost)}\n`);

  mkdirSync(new URL("./reports/", import.meta.url), { recursive: true });
  const report = {
    at: started.toISOString(),
    passed,
    total: results.length,
    totalCostUsd: Number(totalCost.toFixed(4)),
    cases: results.map((r) => ({ name: r.name, ok: r.score.ok, score: r.score.score, models: r.models, costUsd: Number(r.usage.costUsd.toFixed(4)), retrieval: r.retrieval, failed: r.score.failed.map((c) => ({ id: c.id, severity: c.severity, detail: c.detail })), error: r.error })),
  };
  const stamp = started.toISOString().replace(/[:.]/g, "-");
  writeFileSync(new URL(`./reports/${stamp}.json`, import.meta.url), JSON.stringify(report, null, 2));
  writeFileSync(new URL("./reports/latest.json", import.meta.url), JSON.stringify(report, null, 2));
  process.stdout.write(`   report: eval/reports/${stamp}.json\n`);

  process.exit(passed === results.length ? 0 : 1);
}

void main();
