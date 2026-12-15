import { z } from "zod/v4";
import { EXTRACT_MODEL, type StructuredModel } from "./claude";

/** What the compiler returns: one runnable step per action. Kept simple for structured output. */
const CompiledStep = z.object({
  action: z.enum(["goto", "click", "hover", "fill", "select", "press", "expect_text", "expect_visible", "expect_url", "wait"]),
  target: z.string().describe("For goto/expect_url: a path like /cart or a full URL. Otherwise the visible label, button/link text, or field name to match on screen. Empty for press/wait."),
  value: z.string().describe("fill value, select option, key to press, milliseconds to wait, or the text/URL to expect. Empty string when the action needs none."),
  note: z.string().describe("The plain-English line this step was compiled from."),
  condition: z
    .object({
      kind: z.enum(["visible", "not_visible", "text", "url", "cart_empty", "cart_not_empty"]).describe("visible: element/text on screen; not_visible: absent; text: specific text present; url: current URL contains the fragment; cart_empty: the cart has 0 items / is empty; cart_not_empty: the cart has items."),
      target: z.string().describe("The element label/text or URL fragment the condition tests."),
    })
    .nullable()
    .describe('Only for a conditional line that starts with "If"; otherwise null. The step runs only when this holds, else it is skipped.'),
  viewport: z
    .enum(["desktop", "mobile"])
    .nullable()
    .describe('Viewport scope from a "Desktop:"/"Mobile:" section heading. null when the step is outside any such section (runs on both viewports).'),
});
export const CompiledFlow = z.object({ steps: z.array(CompiledStep) });

const SYSTEM = [
  "You convert a QA engineer's plain-English web test into an ordered list of runnable browser steps.",
  "Each instruction line becomes one or more steps. Use exactly these actions:",
  "- goto: open a page. target = a path (e.g. /cart) or a full URL.",
  "- click: click a button or link. target = its visible text or accessible label (e.g. \"Add to cart\").",
  "- hover: move the pointer over an element to reveal a dropdown/submenu (common for desktop nav). target = its visible label (e.g. \"Courses\").",
  "- fill: type into a field. target = the field's visible label or placeholder (e.g. \"Email\"); value = what to type.",
  "- select: choose an option. target = the field label; value = the option text.",
  "- press: press a key. value = the key (e.g. Enter).",
  "- wait: pause. value = milliseconds.",
  "- expect_text: assert text is visible. value = the text.",
  "- expect_visible: assert an element is visible. target = its label or text.",
  "- expect_url: assert the URL. value = a path, full URL, or a fragment it should contain.",
  "Comment lines: ignore any line whose first non-space character is # or // — they are notes for the author and must NOT produce a step. A comment line does not end a Desktop:/Mobile: section (skip it as if absent), and a blank line still does.",
  "Target elements by what a user sees (visible text, labels, roles) — never CSS selectors or ids.",
  "Turn every check the author describes into an expect_* step. Keep the author's order. Put the original line in note.",
  "When an instruction names a page rather than a full URL, use a path for goto; it is resolved against the base URL at run time.",
  "Conditional lines: when a line starts with \"If\" (e.g. \"If the cookie banner is visible, click Accept\"), do NOT make a separate step for the check. Attach a condition to the single action the line governs. That action runs only when the condition holds; otherwise it is skipped and the flow continues.",
  "Pick condition.kind: visible (element/text is shown), not_visible (\"if X is not shown/hidden/absent\"), text (a specific text is present), url (\"if the URL contains /checkout\"). Set condition.target to the element label/text or URL fragment. For every non-conditional step, set condition to null.",
  "An \"If\" with a single action governs only that next action.",
  "If/else with multiple actions: for a line like \"If <condition>, A, B, C. else, D, E.\" do NOT create a separate branching step. Emit each then-action (A, B, C) as its own step with condition = the described condition, and each else-action (D, E) as its own step with the NEGATED condition. Keep order: all then-actions first, then all else-actions.",
  "Negate the else condition by its opposite kind: visible\u2194not_visible, cart_empty\u2194cart_not_empty. For a text/url condition that has an else branch, use the closest opposite (usually not_visible of the same target).",
  "Cart state: \"if cart is 0 / empty\" => condition kind cart_empty; its else actions => cart_not_empty. \"if cart is not empty / has items\" => cart_not_empty (else cart_empty). target may be empty for cart conditions.",
  "Viewport sections: a line that is just \"Desktop:\" or \"Mobile:\" is a heading, not a step. It scopes the steps that follow it until the next blank line or the next such heading. Set viewport=\"desktop\" or \"mobile\" on those steps. Steps outside any section (before the first heading, or after a section ends at a blank line) have viewport=null and run on both viewports.",
  "Never emit a step for the heading line itself. A step scoped to a viewport is skipped (not failed) when a run targets the other viewport.",
].join("\n");

export type CompileInput = { source: string; baseUrl: string; siteName?: string };

/** Compile a flow's plain-English source into runnable steps. One model call; cheap, done once per edit. */
export async function compileSanityFlow(model: StructuredModel, input: CompileInput) {
  const user = `Base URL: ${input.baseUrl || "(unknown)"}\nSite: ${input.siteName || "(unknown)"}\n\nInstructions:\n${input.source}`;
  const res = await model({ schema: CompiledFlow, system: SYSTEM, user, effort: "medium", model: EXTRACT_MODEL });
  return { steps: res.data.steps, usage: res.usage, model: res.model };
}
