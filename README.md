# BranchKit

[![Built with Kiro](https://img.shields.io/badge/Built%20with-Kiro-8a4fff)](docs/kiro-evidence/README.md)

Built with Kiro: spec, five steering files, CLI task runs, two agent hooks (one with a recorded run), a custom gap-finder agent, property tests (13 of 33 design properties) and review passes. The record is in [docs/kiro-evidence/](docs/kiro-evidence/README.md).

**Skeleton Crew structure.** The skeleton is `core/` (schema, expression language, engine, lint L1-L5) plus the block editor in `editor/`. Two different apps are built on it, each in its own folder: `apps/claim` (property claim triage) and `apps/dinner` (dinner planner). Both run the same engine on their own flow in `flows/`. `apps/shared` holds only shared UI helpers (DOM builders, rendering, the "Resolve missing input" section, theme). `core/` imports nothing from `editor/` or `apps/`.

## Try it

- Landing: https://buildwithluan.github.io/skeleton1/
- Block editor: https://buildwithluan.github.io/skeleton1/editor/ (press New to build your own)
- Claim triage app: https://buildwithluan.github.io/skeleton1/apps/claim/
- Dinner app: https://buildwithluan.github.io/skeleton1/apps/dinner/

The demo video matches the repository at commit 7de2f00 in its spoken numbers (263 tests) and in the closing scene (gap-finder agent, 13 property tests). Its screen recordings of the editor and apps were made earlier, at commit 389f2c9, so they do not yet show the plain-words text on nine If blocks, the sixth sample or the one-line demo hint. The video also does not show the "New" button.

## What Kiro fixed

- On save of a broken flow edit, the agent hook ran the lint, which stopped at a JSON parse error (a stray quote). Kiro then found the separate L2 problem (an `unknown` exit pointing at Ready) and fixed both after approval: [hook-run-01.md](docs/kiro-evidence/hook-run-01.md).
- Review 01 found that the engine could report READY for a flow that skipped a required-fact check. Kiro fixed the engine: [review-01.md](docs/kiro-evidence/review-01.md).
- In task run 07, the first lint of the new samples found L2 and L4 findings. Kiro fixed them: see the [timeline](docs/kiro-evidence/README.md).
- While building the round-trip property test (Property 15), Kiro found that `print` wrote large and small numbers as `1e+21` and `1e-7`, which `parse` rejects. It stopped, reported the bug ([run 17](docs/kiro-evidence/cli-run-17-fix-g0-g2.log)) and, after the operator chose to fix the printer (not to restrict the parser), changed `core/expr/print.js` ([run 30](docs/kiro-evidence/cli-run-30-fix-g2b-g7.log), commit `6974b08`).
- The final review found three more problems that Kiro fixed with tests, spec text first: a cycle that lint L5 did not report, prototype-named fact ids such as `constructor` crashing the engine, and impossible dates such as `2025-13-45` accepted in the apps.

A skeleton for **stop-aware decision flows**. A designer assembles a procedure from blocks. One deterministic engine runs it. Every condition has three exits (yes / no / **unknown**), so missing information never silently passes to "ready".

- `editor/`: block editor (Blockly) with connector lines, lint panel and Test_Run trace. Press "New" to start from an empty flow (one Start block) and build your own.
- `apps/claim`: property claim triage assistant. READY is shown as "Investigation checklist ready". It makes no eligibility, coverage, payout or fraud decision. REVIEWED records a human review, not a decision.
- `apps/dinner`: dinner menu picker. It only withholds a candidate while allergy facts are unresolved or declared. It does not certify any dish as safe.
- Three more editor samples, each built to show what the third `unknown` exit stops (all synthetic, none makes an eligibility, coverage, payout, fraud, medical, legal or food-safety decision):
  - `release`: release checklist. A numeric condition (`openCriticalIssues > 0`) and ABSENT versus UNKNOWN: a confirmed "no freeze notice" passes, an unanswered one stops. READY is "checklist ready", not a go decision.
  - `dispatch`: parcel dispatch address check. A Conflict check over three sources (order system, courier label, pick list). Any unknown source stops, any differing source escalates.
  - `venue`: community hall booking pre-check. A compound expression (`expectedGuests > 120 or tablesRequested > 30`) under three-valued logic: true or unknown escalates, false or unknown waits. ABSENT key holder escalates, UNKNOWN waits.
  - `venue (gaps)`: a copy of `venue` with two exits left wrong on purpose (an unwired `unknown` exit and an `unknown` exit that reaches Ready). It is in `examples/gaps/`, not in `flows/`, so `npm run lint:flows` does not check it. It exists to show lint and the gap-finder agent finding the gaps. The editor refuses to run it.
- `core/`: schema, expression language, engine, lint (L1-L5). No AI and no network calls at runtime.

All data is synthetic.

## Prerequisites and install

Node 22 or newer.

```
npm install
```

## Run

```
npm run dev:editor    # block editor
npm run dev:claim     # claim app
npm run dev:dinner    # dinner app
npm run build         # static build in dist/ (landing page, editor, claim, dinner)
```

`dist/index.html` is a landing page linking the three pages. The extra samples live in the editor only (six samples in the dropdown: the five flows in `flows/` and the gaps example). Set `BRANCHKIT_BASE` (for example `/branchkit/`) for a GitHub Pages sub-path. The build needs no server. `.github/workflows/pages.yml` runs the tests, lints the flows and deploys `dist/` to GitHub Pages on push to `main`.

## Checks

```
npm test                 # unit, property and invariant tests (33 files, 272 tests)
npm run test:invariants  # readiness-revocation invariant only
npm run lint:flows       # branch lint L1-L5 on flows/*.json (5 flows); non-zero exit on findings
```

The built pages carry a Content-Security-Policy `<meta>` tag, injected only by `npm run build` (`scripts/csp.js`, `vite.config.js`), not in dev. It sets `default-src 'self'`, `script-src 'self'`, `connect-src 'none'`, `object-src 'none'`, `base-uri 'none'` and `form-action 'none'`. `style-src` still allows `'unsafe-inline'`, because Blockly adds styles at runtime and the landing page has an inline `<style>`. `frame-ancestors` is not used because a `<meta>` tag does not support it. The policy was checked only in headless Chromium (first in Report-Only mode with 0 violations, then enforced through the meta tag). Firefox and Safari were not checked.

## Fixture walkthrough

`fixtures/` holds sixteen synthetic cases (F1-F16). In the editor, load a sample (`claim`, `dinner`, `release`, `dispatch` or `venue`), pick a fixture in "Test run" and press Run. The fixture list shows only the fixtures for the loaded sample. Visited blocks and the connectors the run took are highlighted, and the trace is listed beside the flow.

| Fixture | App | Expected status |
|---|---|---|
| F1 date of loss unknown | claim | WAITING_INPUT |
| F2 roof photo unknown | claim | WAITING_INPUT |
| F3 two accounts, different dates of loss | claim | ESCALATED |
| F4 same date of loss, other dates differ | claim | READY |
| F5 allergies unknown | dinner | WAITING_INPUT, no candidate |
| F6 allergy declared | dinner | ESCALATED, no candidate |
| F7 allergies absent, facts complete | dinner | READY, candidate shown |
| F8 freeze notice unknown | release | WAITING_INPUT |
| F9 two open critical issues | release | ESCALATED (release manager) |
| F10 freeze notice ABSENT, facts complete | release | READY |
| F11 courier label postcode unknown | dispatch | WAITING_INPUT |
| F12 pick list postcode differs | dispatch | ESCALATED (dispatch supervisor) |
| F13 three postcodes agree, gift note ABSENT | dispatch | READY |
| F14 tables requested unknown, guests under limit | venue | WAITING_INPUT |
| F15 guests over limit while tables unknown | venue | ESCALATED (venue coordinator) |
| F16 counts within limits, key holder known | venue | READY |

## Limitations and non-goals

No runtime LLM calls, model training, eligibility, coverage, payout or fraud decisions, food-safety assurance, servers, accounts, databases, or real cases. Text-to-expression conversion happens at authoring time; the editor only stores an expression after the designer approves it and it parses.

Known limits:

- The block editor uses Blockly's default pointer-oriented interaction; keyboard-only block wiring is not supported.
- Lint cost grows steeply with required facts times blocks. A synthetic flow with 1500 required facts and 3000 blocks took about 4.0 s to lint (three runs, 3.97 to 4.08 s, Node 22.22 on the build machine). Only that one size was measured. Flows of tens of blocks lint instantly, and the code was not changed.
- A number literal with more than 308 integer digits parses to Infinity, and `print` then throws a RangeError. This was left as it is.
- The Content-Security-Policy was checked in Chromium only (see above).
- The apps got a fixed `aria-live` status region. It was checked in the browser's accessibility tree, not with a screen reader.
- Dates must be real calendar dates (`2025-13-45` is rejected). Lint L5 reports cycles, so a flow with a loop is a lint finding and the engine refuses to run it.

## How Kiro was used

The full record is in [`docs/kiro-evidence/README.md`](docs/kiro-evidence/README.md): a timeline of every Kiro session (IDE and CLI) and the raw CLI logs. Nine sessions (the spec work, the IDE task run, CLI runs 01 to 05 and the two hook runs) have a readable transcript in `docs/kiro-evidence/sessions/`. CLI runs 06 to 15 have no transcript (most have a raw log), and runs 16 to 30 have the raw CLI log only.

**Spec-driven development.** The spec in `.kiro/specs/branchkit/` was generated in the Kiro IDE (requirements first) from `docs/PRD.md`. `requirements.md` has numbered acceptance criteria in EARS form ("THE Engine SHALL ..."). `design.md` lists 33 numbered correctness properties, for example Property 7, the readiness-revocation invariant. `tasks.md` is the ordered task list, and the CLI runs ticked tasks off in it. Because the task list, steering and PRD were the input of each run, the CLI sessions started from the same written rules instead of a fresh prompt. The evidence does not include a side-by-side run done ad hoc ("vibe coding"), so this README makes no measured comparison. What it does show: review 01 found a gap against requirements 2.8 and 4.5 (READY with an unresolved required fact) by checking the code against the spec, and the later fixes changed the spec text before the code: the printer rule (requirements 5.19, 5.20), lint L5 cycles (6.13), fact and block ids as ordinary keys (1.9) and the shared date check (10.6) were written into `requirements.md` and `design.md` first, then implemented with tests (task 19 in `tasks.md`).

**Kiro IDE and Kiro CLI.** The IDE was used for the interactive parts: spec authoring (steering files, then requirements, design and tasks sub-agents; the spec was updated in place when the PRD changed), the first part of the task run, and the agent hook demonstration, where an edit was saved in the editor and the hook fired. The CLI was used for non-interactive task runs (runs 01 to 04, 07), the pre-submission reviews, polish passes, push runs, documentation runs and the post-review fix runs 16 to 30 (plan, fixes and a text-to-expression session; several ran in parallel git worktrees and were merged into `main` afterwards), each with the steering and spec as input and a log in `docs/kiro-evidence/`. The IDE run of the task list was interrupted at task 3.2, and CLI run 01 continued from there. Runs 03 and 04 fixed problems found when the built pages were reviewed in a headless browser.

**Steering.** `.kiro/steering/product.md` holds the purpose, the "runtime has no AI" rule and the non-goals. `blocks.md` holds the state contract, the block set, the expression grammar and lint rules L1-L5. `safety.md` holds the wording and data rules (READY in the claim app is "Investigation checklist ready", no food-safety assurance, synthetic data only, no runtime model calls, no push before approval). Two more steering files were added in the fix work: `expression-authoring.md` (`inclusion: manual`) and `ui-conventions.md` (`inclusion: fileMatch` for `apps/**` and `editor/**`), so there are five files and three inclusion modes. In the recorded checks the CLI's default non-interactive engine loaded only the three always-on files; with `--agent-engine v3` the `fileMatch` file loaded after an `editor/` file was read and the `manual` file stayed out ([runs 22 to 24](docs/kiro-evidence/README.md)). The two new modes therefore only worked on the V3 engine. The rule that mattered most in the record is the `blocks.md` rule that no `unknown` exit may reach Stop: Ready (L2) together with the readiness-revocation invariant: the hook run used it to call the broken edit wrong, and task run 07 used L2 and L4 to fix its own new samples. CLI runs received the three files in context, and the push runs carried out the "do not push before approval" rule by pushing only on the builder's instruction.

**Agent hook.** `.kiro/hooks/lint-and-invariants-on-save.kiro.hook` fires on save of `flows/*.json` or `core/**/*.js` and asks the agent to run `npm run lint:flows` and `npm run test:invariants`, and to propose a fix without applying it before approval. In the recorded run ([hook-run-01.md](docs/kiro-evidence/hook-run-01.md)) an edit to `flows/dinner.flow.json` pointed the `unknown` exit of `checkPantry` at `ready` and left a stray quote. Lint could not parse the file, and the invariant test passed without reading the broken file. Kiro found the typo and the L2 problem under it, restored the exit after approval, and the re-fired hook reported lint 0 findings and the invariant test passing. The edit was typed by Claude on the builder's instruction as a demonstration, not an accidental mistake. A second hook, `.kiro/hooks/test-on-ui-save.kiro.hook`, runs the tests when `apps/` or `editor/` files are saved. It was added but has no recorded run, because firing it needs a save in the Kiro IDE and none was made.

**Text to expression.** The plain-words conditions for the nine If blocks were written by Claude on the builder's behalf before the session ([input](docs/kiro-evidence/text-to-expression-input.md)), and Claude gave the approvals on the builder's delegation. In a first run without write tools, Kiro drafted grammar text without opening the flows, checked it with the parser and compared it with the existing expressions ([proposal](docs/kiro-evidence/text-to-expression-proposal.md)): seven drafts matched, one differed in form (`>= 1` against `> 0`), and one used a guessed fact id. Two deliberately ambiguous conditions were answered with questions instead of expressions. A second run wrote only the approved items as `conditionText`. No `expression` was changed.

**Gap finder.** `.kiro/agents/gap-finder.json` is a custom agent with read, grep, glob and a shell limited to lint and the parser. It has no write tool. On `examples/gaps/venue-gaps.flow.json` it reported the two planted gaps and a diff to close them ([run 20](docs/kiro-evidence/cli-run-20-fix-g4-gap-finder-run1.log)). On the five real flows it found nothing beyond lint ([run 21](docs/kiro-evidence/cli-run-21-fix-g4-gap-finder-run3.log)). The approved fix was applied to a copy outside the repository only.

**Property-based testing.** 13 of the 33 correctness properties in `design.md` are implemented as fast-check tests, found by counting the `Feature: branchkit, Property N` tags in `tests/`: Properties 3, 7, 11 to 19, 21 and 22, in 13 files with 80 to 1000 runs per property (`tests/invariants/readiness-revocation.test.js`, Property 7, runs 1000 times). One more fast-check test, without a tag, covers prototype-named ids in `tests/unit/prototype-keys.test.js`. The other 20 properties are not implemented as property tests. The full suite (`npm test`) is 33 files and 272 tests, all passing.

A property test found a real bug. While Kiro built the generator for Property 15 (round trip from text), it found that `print` wrote `1e+21` and `1e-7`, which `parse` rejects. It reproduced the bug through the real API and the printer was fixed (commit `6974b08`). Two limits were also recorded in a mutation run kept outside the repository: the first committed Property 15 did not catch the old printer, because its generator rarely produced numbers with more than 21 digits (Property 14 and the unit tests did; the generator was fixed in `7c39d2f` and the rerun caught it), and it did not catch `<=` read as `<`, because a wrong parse still round-trips with itself. The stronger version compares with the tree the text was generated from. The lint L5 cycle gap, the prototype-name crashes, the `Proxy` and the date-check differences came from the final review, not from a property test. Review 01 shows the same kind of limit: the invariant test only generates flows that already pass lint, so it could not see the engine returning READY for a flow that skips a required-fact check. That was found by review and closed in the engine with unit tests.

**Used and not used.** `.kiro/` now holds five steering files (three always on, one `manual`, one `fileMatch`), the spec, two hooks (only the first has a recorded run) and one custom agent, `gap-finder`. MCP servers and Powers were not used, and there are no MCP settings.

- **CLI task runs**: logs are `cli-run-01-core.log` to `cli-run-30-fix-g2b-g7.log` in `docs/kiro-evidence/`. Runs 16 to 30 have the raw log only, no transcript.
- **Review 01** ([review-01.md](docs/kiro-evidence/review-01.md), log `cli-run-05-review.log`): found that the engine could report READY at `Stop: Ready` for a flow that skips a required-fact check, fixed it with tests, and also fixed lost focus after edits in the two apps and missing accessible labels. **Review 02** ([review-02.md](docs/kiro-evidence/review-02.md)) was a UI and code polish pass; it found no engine, lint or app-logic bug.

## Provenance

- Concept: the builder.
- Code: built by Kiro from the spec.
- Claude (a non-Kiro AI) assisted with reasoning, drafted `docs/PRD.md`, reviewed the built pages, and operated the Kiro IDE and CLI on the builder's instruction (prompts and approvals). It did not write the application code; it added the GitHub Pages workflow (`.github/workflows/pages.yml`) and the hook transcript export.
- Claude also wrote the nine plain-words conditions stored as `conditionText` in `flows/*.json` (on the builder's behalf, before the text-to-expression session) and gave the approvals in that session and for the gap-finder fix on the builder's delegation. Kiro drafted the expressions and wrote the approved text into the flows.

## License and third-party

Repository license: MIT (`LICENSE`). Third-party: [Google Blockly](https://github.com/google/blockly), Apache-2.0, bundled in the editor build (including its `media/` assets). Vite, Vitest and fast-check are build and test tools.
