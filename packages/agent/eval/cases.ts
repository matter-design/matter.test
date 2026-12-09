import { readFileSync } from "node:fs";
import type { SourceType } from "@mattertest/core";
import type { ProjectContext } from "../src/pipeline";
import type { Expectations } from "./score";

export type SourceSpec = { name: string; type: SourceType; fixture: string; note?: string };
export type EvalCase = {
  name: string;
  ctx: Omit<ProjectContext, "guidelines">;
  sources: SourceSpec[];
  expect: Expectations;
};

/** Load a fixture by name from the shared test fixtures. */
export const fixture = (name: string): Buffer => readFileSync(new URL(`../test/fixtures/${name}`, import.meta.url));

/**
 * The golden set. Each case is a real source (or sources) plus the coverage and topics a good draft must hit.
 * Expectations are deliberately tolerant — topic substrings and count ranges, not exact strings — because the
 * model's wording varies run to run. Tighten them as the drafter stabilises.
 */
export const CASES: EvalCase[] = [
  {
    name: "Checkout v2 brief (markdown)",
    ctx: { project: "Checkout v2", client: "Northwind Outdoor", platform: "bigcommerce", siteUrl: "https://shop.test" },
    sources: [{ name: "checkout-brief.md", type: "md", fixture: "checkout-brief.md" }],
    expect: {
      requirements: {
        min: 8,
        max: 40,
        // Concrete behaviours the brief spells out; a good extraction surfaces each.
        mustCover: ["guest", "click-and-collect", "promo code", "expired", "gift card", "afterpay", "declined", "wcag", "express"],
      },
      // Section 7 says "load fast on mobile" with no number — a good run asks the client for the target.
      questions: { min: 1, mustAsk: ["mobile"] },
    },
  },
  {
    name: "Product-page walkthrough (Loom transcript)",
    ctx: { project: "PDP tweaks", client: "Northwind Outdoor", platform: "bigcommerce", siteUrl: "https://shop.test" },
    sources: [{ name: "PDP walkthrough", type: "transcript", fixture: "walkthrough.vtt" }],
    expect: {
      requirements: { min: 3, max: 15, mustCover: ["size guide", "drawer", "unit", "star", "notify", "email"] },
      // The speaker says "I'm not sure yet if we also do SMS" — a good run raises it as an open question.
      questions: { min: 1, mustAsk: ["sms"] },
    },
  },
];
