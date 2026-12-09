import { describe, expect, it } from "vitest";
import { scoreCase, type Expectations, type ScoreInput } from "../eval/score";

const exp: Expectations = {
  requirements: { min: 2, max: 5, mustCover: ["promo", "guest"] },
  questions: { min: 1, mustAsk: ["mobile"] },
};

/** A clean run: enough requirements covering the topics, a mobile question, complete coverage, clean citations. */
const good: ScoreInput = {
  requirements: [
    { key: "REQ-01", title: "Promo codes", text: "A valid promo code shows a discount", area: "Checkout" },
    { key: "REQ-02", title: "Guest checkout", text: "Guests can check out without an account", area: "Checkout" },
  ],
  questions: [{ question: "What is the target load time on mobile?", why: "No number given" }],
  extractReport: { unknownRefs: 0, droppedRequirements: 0 },
  plan: {
    gaps: [],
    scenarios: [{ kind: "happy", testCases: [{ automationCandidate: true }] }],
    stories: [{ ref: "S1" }],
    report: { unknownRefs: 0, unknownRequirements: 0 },
  },
};

describe("scoreCase", () => {
  it("passes a clean run and reports a high score", () => {
    const s = scoreCase(good, exp);
    expect(s.ok).toBe(true);
    expect(s.failed).toEqual([]);
    expect(s.score).toBe(1);
  });

  it("fails on a coverage gap (required)", () => {
    const s = scoreCase({ ...good, plan: { ...good.plan, gaps: [{ key: "REQ-01", missing: "negative" }] } }, exp);
    expect(s.ok).toBe(false);
    expect(s.failed.map((c) => c.id)).toContain("coverage-complete");
  });

  it("fails when an expected requirement topic is missing (required)", () => {
    const s = scoreCase({ ...good, requirements: [good.requirements[0]!, { key: "REQ-02", title: "Shipping", text: "Free over $99", area: null }] }, exp);
    expect(s.ok).toBe(false);
    expect(s.failed.find((c) => c.id === "req-cover")?.detail).toContain("guest");
  });

  it("fails when the expected client question isn't raised (required)", () => {
    const s = scoreCase({ ...good, questions: [] }, exp);
    expect(s.ok).toBe(false);
    expect(s.failed.map((c) => c.id)).toEqual(expect.arrayContaining(["questions-min", "questions-ask"]));
  });

  it("flags an invented citation as an invariant failure", () => {
    const s = scoreCase({ ...good, plan: { ...good.plan, report: { unknownRefs: 3, unknownRequirements: 0 } } }, exp);
    expect(s.ok).toBe(false);
    expect(s.failed.find((c) => c.id === "plan-citations")?.severity).toBe("invariant");
  });

  it("keeps soft checks out of the pass/fail verdict", () => {
    // Over the max and no automation candidate: soft checks fail, but the case is still OK.
    const s = scoreCase(
      { ...good, requirements: [...good.requirements, { key: "REQ-03", title: "a promo guest x", text: "x", area: null }, { key: "REQ-04", title: "y", text: "y", area: null }, { key: "REQ-05", title: "z", text: "z", area: null }, { key: "REQ-06", title: "w", text: "w", area: null }], plan: { ...good.plan, scenarios: [{ kind: "happy", testCases: [{ automationCandidate: false }] }] } },
      exp,
    );
    expect(s.ok).toBe(true);
    expect(s.failed.map((c) => c.id)).toEqual(expect.arrayContaining(["req-count-max", "automation-flagged"]));
    expect(s.failed.every((c) => c.severity === "soft")).toBe(true);
  });
});
