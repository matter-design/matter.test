# Drafter golden-set eval

A quality harness for the doc-to-tests drafter (`src/pipeline.ts`). It runs the real extract -> plan
pipeline over a fixed set of sources and grades the output, so changes to prompts, models, or the retrieval
step can be checked for regressions before they ship.

## Run it

```
pnpm --filter @mattertest/agent eval
```

Needs `ANTHROPIC_API_KEY` (the script reads `../../.env`). It calls the real model, so it costs a few cents
per run and is **not** part of `pnpm test`. Exit code is non-zero if any case fails an invariant or required
check. A JSON report lands in `eval/reports/` (git-ignored); `latest.json` is handy to diff across runs.

## What it checks

Per case (`cases.ts`):

- **invariant** — plumbing that should hold regardless of the model (citations resolve, scenarios have cases).
  A failure here means something upstream regressed.
- **required** — quality the model controls: coverage is complete (a positive scenario per requirement, a
  negative per critical one), the expected requirement topics were found, and the document's deliberate gaps
  were raised as client questions.
- **soft** — nudges (count bounds, automation flags) that are reported but don't fail the run.

Expectations are tolerant on purpose — topic substrings and count ranges, not exact strings — because the
model's wording varies. The scorer (`score.ts`) is pure and covered by `test/score.test.ts` in CI.

## Notes

- Project QA guidelines are **not** applied here; the eval exercises the core drafter. Add a guidelines case
  if you want to measure their effect.
- To add a case: drop a fixture in `../test/fixtures/`, add an entry to `CASES` with its expected topics.
- The large case sets `retrieval: { minCharsToTrim: 20_000 }` so a moderate fixture still exercises the
  retrieval path. **Production is unaffected** — the worker uses the real 60k threshold. The point of the case
  is to confirm coverage stays complete when the context is trimmed, not to reproduce production's exact cutoff.
- Retrieval trims plan *input*, not output. A pathologically dense brief (100+ requirements) will still blow the
  plan's output budget — that's the separate planning-output lever, not a retrieval problem.
