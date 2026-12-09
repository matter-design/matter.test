import type { CoverageGap } from "../src/schemas";

/**
 * A narrowed view of the drafter's output — just the fields the scorer reads. The real objects from
 * `extractRequirements`/`draftPlan` are structurally assignable to it, so `run.ts` passes them straight in,
 * and `score.test.ts` builds small literals by hand.
 */
export type ScoreInput = {
  requirements: { key: string; title: string; text: string; area: string | null }[];
  questions: { question: string; why: string }[];
  extractReport: { unknownRefs: number; droppedRequirements: number };
  plan: {
    gaps: CoverageGap[];
    scenarios: { kind: string; testCases: { automationCandidate: boolean }[] }[];
    stories: { ref: string }[];
    report: { unknownRefs: number; unknownRequirements: number };
  };
};

export type Expectations = {
  /** How many requirements a good extraction finds, and topics that must each appear in at least one of them. */
  requirements: { min: number; max?: number; mustCover: string[] };
  /** Client questions a good run raises for the document's deliberate gaps. */
  questions: { min: number; mustAsk: string[] };
};

export type Severity = "invariant" | "required" | "soft";
/** One graded check. `invariant` failing means a regression in the plumbing; `required` is a quality miss; `soft` is a nudge. */
export type Check = { id: string; label: string; severity: Severity; pass: boolean; detail?: string };
export type CaseScore = { checks: Check[]; ok: boolean; score: number; failed: Check[] };

const lc = (s: string) => s.toLowerCase();
/** Each needle appears (case-insensitively) in some haystack. Returns the needles that didn't. */
const missing = (needles: string[], hays: string[]) => needles.filter((n) => !hays.some((h) => h.includes(lc(n))));

/** Grade one case's output against its expectations. */
export function scoreCase(r: ScoreInput, exp: Expectations): CaseScore {
  const reqHay = r.requirements.map((q) => lc(`${q.title} ${q.text} ${q.area ?? ""}`));
  const qHay = r.questions.map((q) => lc(`${q.question} ${q.why}`));
  const reqMiss = missing(exp.requirements.mustCover, reqHay);
  const askMiss = missing(exp.questions.mustAsk, qHay);
  const overMax = exp.requirements.max != null && r.requirements.length > exp.requirements.max;

  const checks: Check[] = [
    // Plumbing invariants — these pass regardless of the model unless something upstream regressed.
    { id: "extract-citations", severity: "invariant", label: "Every extracted requirement cited a real passage", pass: r.extractReport.unknownRefs === 0, detail: r.extractReport.unknownRefs ? `${r.extractReport.unknownRefs} invented passage refs` : undefined },
    { id: "plan-citations", severity: "invariant", label: "Every plan citation resolved", pass: r.plan.report.unknownRefs === 0, detail: r.plan.report.unknownRefs ? `${r.plan.report.unknownRefs} invented passage refs` : undefined },
    { id: "plan-known-reqs", severity: "invariant", label: "Every scenario cited a known requirement", pass: r.plan.report.unknownRequirements === 0, detail: r.plan.report.unknownRequirements ? `${r.plan.report.unknownRequirements} unknown requirement keys` : undefined },
    { id: "scenarios-have-cases", severity: "invariant", label: "Every scenario has at least one test case", pass: r.plan.scenarios.every((s) => s.testCases.length > 0) },

    // Quality — the signals the model actually controls.
    { id: "coverage-complete", severity: "required", label: "Coverage complete (positive per requirement, negative per critical)", pass: r.plan.gaps.length === 0, detail: r.plan.gaps.length ? r.plan.gaps.map((g) => `${g.key}:${g.missing}`).join(", ") : undefined },
    { id: "req-count-min", severity: "required", label: `At least ${exp.requirements.min} requirements`, pass: r.requirements.length >= exp.requirements.min, detail: `found ${r.requirements.length}` },
    { id: "req-cover", severity: "required", label: "All expected requirement topics found", pass: reqMiss.length === 0, detail: reqMiss.length ? `missing: ${reqMiss.join(", ")}` : undefined },
    { id: "questions-min", severity: "required", label: `At least ${exp.questions.min} client question(s)`, pass: r.questions.length >= exp.questions.min, detail: `found ${r.questions.length}` },
    { id: "questions-ask", severity: "required", label: "All expected client questions raised", pass: askMiss.length === 0, detail: askMiss.length ? `missing: ${askMiss.join(", ")}` : undefined },

    // Soft nudges — recorded, but don't fail the case.
    { id: "req-count-max", severity: "soft", label: exp.requirements.max != null ? `No more than ${exp.requirements.max} requirements` : "Requirement count bounded", pass: !overMax, detail: overMax ? `found ${r.requirements.length}` : undefined },
    { id: "stories-present", severity: "soft", label: "At least one user story", pass: r.plan.stories.length > 0 },
    { id: "automation-flagged", severity: "soft", label: "Some test case marked an automation candidate", pass: r.plan.scenarios.some((s) => s.testCases.some((t) => t.automationCandidate)) },
    { id: "no-dropped-reqs", severity: "soft", label: "No extracted requirements dropped as untraceable", pass: r.extractReport.droppedRequirements === 0, detail: r.extractReport.droppedRequirements ? `${r.extractReport.droppedRequirements} dropped` : undefined },
  ];

  const failed = checks.filter((c) => !c.pass);
  const ok = !failed.some((c) => c.severity === "invariant" || c.severity === "required");
  const score = Math.round((checks.filter((c) => c.pass).length / checks.length) * 100) / 100;
  return { checks, ok, score, failed };
}
