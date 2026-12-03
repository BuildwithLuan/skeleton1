# BranchKit

[![Built with Kiro](https://img.shields.io/badge/Built%20with-Kiro-8a4fff)](docs/kiro-evidence/README.md)

Built with Kiro: spec, steering, CLI task runs, an agent hook and a review pass. The record is in [docs/kiro-evidence/](docs/kiro-evidence/README.md).

**Skeleton Crew structure.** The skeleton is `core/` (schema, expression language, engine, lint L1-L5) plus the block editor in `editor/`. Two different apps are built on it, each in its own folder: `apps/claim` (property claim triage) and `apps/dinner` (dinner planner). Both run the same engine on their own flow in `flows/`. `apps/shared` holds only shared UI helpers (DOM builders, rendering, the "Resolve missing input" section, theme). `core/` imports nothing from `editor/` or `apps/`.

## Try it

- Landing: https://buildwithluan.github.io/skeleton1/
- Block editor: https://buildwithluan.github.io/skeleton1/editor/
- Claim triage app: https://buildwithluan.github.io/skeleton1/apps/claim/
- Dinner app: https://buildwithluan.github.io/skeleton1/apps/dinner/

## What Kiro fixed

- On save of a broken flow edit, the agent hook ran the lint, which stopped at a JSON parse error (a stray quote). Kiro then found the separate L2 problem (an `unknown` exit pointing at Ready) and fixed both after approval: [hook-run-01.md](docs/kiro-evidence/hook-run-01.md).
- Review 01 found that the engine could report READY for a flow that skipped a required-fact check. Kiro fixed the engine: [review-01.md](docs/kiro-evidence/review-01.md).
- In task run 07, the first lint of the new samples found L2 and L4 findings. Kiro fixed them: see the [timeline](docs/kiro-evidence/README.md).

A skeleton for **stop-aware decision flows**. A designer assembles a procedure from blocks. One deterministic engine runs it. Every condition has three exits (yes / no / **unknown**), so missing information never silently passes to "ready".

- `editor/`: block editor (Blockly) with connector lines, lint panel and Test_Run trace.
- `apps/claim`: property claim triage assistant. READY is shown as "Investigation checklist ready". It makes no eligibility, coverage, payout or fraud decision. REVIEWED records a human review, not a decision.
- `apps/dinner`: dinner menu picker. It only withholds a candidate while allergy facts are unresolved or declared. It does not certify any dish as safe.
- Three more editor samples, each built to show what the third `unknown` exit stops (all synthetic, none makes an eligibility, coverage, payout, fraud, medical, legal or food-safety decision):
  - `release`: release checklist. A numeric condition (`openCriticalIssues > 0`) and ABSENT versus UNKNOWN: a confirmed "no freeze notice" passes, an unanswered one stops. READY is "checklist ready", not a go decision.
  - `dispatch`: parcel dispatch address check. A Conflict check over three sources (order system, courier label, pick list). Any unknown source stops, any differing source escalates.
  - `venue`: community hall booking pre-check. A compound expression (`expectedGuests > 120 or tablesRequested > 30`) under three-valued logic: true or unknown escalates, false or unknown waits. ABSENT key holder escalates, UNKNOWN waits.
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

`dist/index.html` is a landing page linking the three pages. The extra samples live in the editor only. Set `BRANCHKIT_BASE` (for example `/branchkit/`) for a GitHub Pages sub-path. The build needs no server. `.github/workflows/pages.yml` runs the tests, lints the flows and deploys `dist/` to GitHub Pages on push to `main`.

## Checks

```
npm test                 # unit and invariant tests
npm run test:invariants  # readiness-revocation invariant only
npm run lint:flows       # branch lint L1-L5 on flows/*.json; non-zero exit on findings
```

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

## How Kiro was used

The full record is in [`docs/kiro-evidence/README.md`](docs/kiro-evidence/README.md): a timeline of every Kiro session (IDE and CLI) with a readable transcript of each in `docs/kiro-evidence/sessions/`, and the raw CLI logs.

**Spec-driven development.** The spec in `.kiro/specs/branchkit/` was generated in the Kiro IDE (requirements first) from `docs/PRD.md`. `requirements.md` has numbered acceptance criteria in EARS form ("THE Engine SHALL ..."). `design.md` lists 33 numbered correctness properties, for example Property 7, the readiness-revocation invariant. `tasks.md` is the ordered task list, and the CLI runs ticked tasks off in it. Because the task list, steering and PRD were the input of each run, the CLI sessions started from the same written rules instead of a fresh prompt. The evidence does not include a side-by-side run done ad hoc ("vibe coding"), so this README makes no measured comparison. What it does show: review 01 found a gap against requirements 2.8 and 4.5 (READY with an unresolved required fact) by checking the code against the spec, and the optional property-test sub-tasks in `tasks.md` were left unticked.

**Kiro IDE and Kiro CLI.** The IDE was used for the interactive parts: spec authoring (steering files, then requirements, design and tasks sub-agents; the spec was updated in place when the PRD changed), the first part of the task run, and the agent hook demonstration, where an edit was saved in the editor and the hook fired. The CLI was used for non-interactive task runs (runs 01 to 04, 07), the pre-submission reviews, polish passes, push runs and documentation runs, each with the steering and spec as input and a log in `docs/kiro-evidence/`. The IDE run of the task list was interrupted at task 3.2, and CLI run 01 continued from there. Runs 03 and 04 fixed problems found when the built pages were reviewed in a headless browser.

**Steering.** `.kiro/steering/product.md` holds the purpose, the "runtime has no AI" rule and the non-goals. `blocks.md` holds the state contract, the block set, the expression grammar and lint rules L1-L5. `safety.md` holds the wording and data rules (READY in the claim app is "Investigation checklist ready", no food-safety assurance, synthetic data only, no runtime model calls, no push before approval). The rule that mattered most in the record is the `blocks.md` rule that no `unknown` exit may reach Stop: Ready (L2) together with the readiness-revocation invariant: the hook run used it to call the broken edit wrong, and task run 07 used L2 and L4 to fix its own new samples. CLI runs received the three files in context, and the push runs carried out the "do not push before approval" rule by pushing only on the builder's instruction.

**Agent hook.** `.kiro/hooks/lint-and-invariants-on-save.kiro.hook` fires on save of `flows/*.json` or `core/**/*.js` and asks the agent to run `npm run lint:flows` and `npm run test:invariants`, and to propose a fix without applying it before approval. In the recorded run ([hook-run-01.md](docs/kiro-evidence/hook-run-01.md)) an edit to `flows/dinner.flow.json` pointed the `unknown` exit of `checkPantry` at `ready` and left a stray quote. Lint could not parse the file, and the invariant test passed without reading the broken file. Kiro found the typo and the L2 problem under it, restored the exit after approval, and the re-fired hook reported lint 0 findings and the invariant test passing. The edit was typed by Claude on the builder's instruction as a demonstration, not an accidental mistake.

**Property-based testing.** Two fast-check properties exist: `tests/invariants/readiness-revocation.test.js` (1000 runs) generates random lint-clean flows, facts and edit sequences, and checks that the engine never reports READY or REVIEWED while a required fact is unresolved. `tests/property/l2.property.test.js` (300 runs) checks that lint L2 reports exactly the blocks whose `unknown` exit can reach Stop: Ready. The design lists 33 correctness properties; two of them are implemented as fast-check property tests (1000 and 300 runs). The full suite (`npm test`) is 15 files and 150 tests, all passing. The properties did not record a bug of their own. Review 01 shows their limit: the invariant test only generates flows that already pass lint, so it could not see the engine returning READY for a flow that skips a required-fact check. That gap was found by review and closed in the engine with unit tests.

**Not used.** No custom agents, MCP servers or Powers: `.kiro/` contains only `steering/`, `specs/` and one hook, and has no agent or MCP settings.

- **CLI task runs**: logs are `cli-run-01-core.log` to `cli-run-14-push.log` in `docs/kiro-evidence/`.
- **Review 01** ([review-01.md](docs/kiro-evidence/review-01.md), log `cli-run-05-review.log`): found that the engine could report READY at `Stop: Ready` for a flow that skips a required-fact check, fixed it with tests, and also fixed lost focus after edits in the two apps and missing accessible labels. **Review 02** ([review-02.md](docs/kiro-evidence/review-02.md)) was a UI and code polish pass; it found no engine, lint or app-logic bug.

## Provenance

- Concept: the builder.
- Code: built by Kiro from the spec.
- Claude (a non-Kiro AI) assisted with reasoning, drafted `docs/PRD.md`, reviewed the built pages, and operated the Kiro IDE and CLI on the builder's instruction (prompts and approvals). It did not write the application code; it added the GitHub Pages workflow (`.github/workflows/pages.yml`) and the hook transcript export.

## License and third-party

Repository license: MIT (`LICENSE`). Third-party: [Google Blockly](https://github.com/google/blockly), Apache-2.0, bundled in the editor build (including its `media/` assets). Vite, Vitest and fast-check are build and test tools.
