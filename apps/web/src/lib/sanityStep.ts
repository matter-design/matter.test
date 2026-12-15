import type { SanityCondition, SanityStep } from "@mattertest/core";

/** Short category tag shown before each step. */
export const ACTION_LABEL: Record<string, string> = {
  goto: "OPEN", click: "CLICK", hover: "HOVER", fill: "FILL", select: "SELECT",
  press: "PRESS", wait: "WAIT", expect_text: "CHECK", expect_visible: "CHECK", expect_url: "CHECK",
};

const q = (s: string) => `“${s}”`; // curly quotes around a user-visible label

function conditionText(c: SanityCondition): string {
  switch (c.kind) {
    case "cart_empty": return "the cart is empty";
    case "cart_not_empty": return "the cart has items";
    case "url": return `the URL contains ${q(c.target)}`;
    case "not_visible": return `${q(c.target)} is not visible`;
    default: return `${q(c.target)} is visible`;
  }
}

/** The object phrase of a step, without the leading verb (the ACTION_LABEL tag carries that). */
function stepObject(step: SanityStep): string {
  const t = step.target || "";
  const v = step.value || "";
  switch (step.action) {
    case "goto": return !t || t === "/" ? "the homepage" : t;
    case "click": return q(t);
    case "hover": return `over ${q(t)}`;
    case "fill": return `${q(t)} with ${q(v)}`;
    case "select": return `${q(v)} in ${q(t)}`;
    case "press": return `the ${v || "Enter"} key`;
    case "wait": { const ms = Number(v) || 1000; return ms >= 1000 ? `${ms / 1000}s` : `${ms}ms`; }
    case "expect_text": return `that ${q(v || t)} is shown`;
    case "expect_visible": return `that ${q(t)} is visible`;
    case "expect_url": return `the URL contains ${q(v || t)}`;
    default: return t;
  }
}

/** A readable description of a step, e.g. "the homepage", "“Enroll Now” — only if the cart is empty". */
export function stepText(step: SanityStep): string {
  let s = stepObject(step);
  if (step.condition) s += ` — only if ${conditionText(step.condition)}`;
  return s;
}
