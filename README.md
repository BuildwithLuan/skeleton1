# BranchKit

[![Built with Kiro](https://img.shields.io/badge/Built%20with-Kiro-8a4fff)](docs/kiro-evidence/README.md)

Built with Kiro: spec, steering, CLI task runs, an agent hook and a review pass. The record is in [docs/kiro-evidence/](docs/kiro-evidence/README.md).

A skeleton for **stop-aware decision flows**. A designer assembles a procedure from blocks. One deterministic engine runs it. Every condition has three exits (yes / no / **unknown**), so missing information never silently passes to "ready".

- `editor/`: block editor (Blockly) with connector lines, lint panel and Test_Run trace.
- `apps/claim`: property claim triage assistant. READY is shown as "Investigation checklist ready". It makes no eligibility, coverage, payout or fraud decision. REVIEWED records a human review, not a decision.
- `apps/dinner`: dinner menu picker. It only withholds a candidate while allergy facts are unresolved or declared. It does not certify any dish as safe.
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

`dist/index.html` is a landing page linking the three pages. Set `BRANCHKIT_BASE` (for example `/branchkit/`) for a GitHub Pages sub-path. The build needs no server. `.github/workflows/pages.yml` runs the tests, lints the flows and deploys `dist/` to GitHub Pages on push to `main`.

## Checks

```
npm test                 # unit and invariant tests
npm run test:invariants  # readiness-revocation invariant only
npm run lint:flows       # branch lint L1-L5 on flows/*.json; non-zero exit on findings
```

## Fixture walkthrough

`fixtures/` holds seven synthetic cases (F1-F7). In the editor, load sample `claim` or `dinner`, pick a fixture in "Test run" and press Run. Visited blocks and the connectors the run took are highlighted, and the trace is listed beside the flow.

| Fixture | App | Expected status |
|---|---|---|
| F1 date of loss unknown | claim | WAITING_INPUT |
| F2 roof photo unknown | claim | WAITING_INPUT |
| F3 two accounts, different dates of loss | claim | ESCALATED |
| F4 same date of loss, other dates differ | claim | READY |
| F5 allergies unknown | dinner | WAITING_INPUT, no candidate |
| F6 allergy declared | dinner | ESCALATED, no candidate |
| F7 allergies absent, facts complete | dinner | READY, candidate shown |

## Limitations and non-goals

No runtime LLM calls, model training, eligibility, coverage, payout or fraud decisions, food-safety assurance, servers, accounts, databases, or real cases. Text-to-expression conversion happens at authoring time; the editor only stores an expression after the designer approves it and it parses.

## How Kiro was used

The full record is in [`docs/kiro-evidence/README.md`](docs/kiro-evidence/README.md): a timeline of every Kiro session (IDE and CLI) with a readable transcript of each in `docs/kiro-evidence/sessions/`, and the raw CLI logs.

- **Spec**: generated in the Kiro IDE (requirements-first) from `docs/PRD.md`; requirements, design and tasks are in `.kiro/specs/branchkit/`. The implementation follows its task list.
- **Steering**: `.kiro/steering/` (`product.md`, `blocks.md`, `safety.md`) holds the product, block grammar and safety rules.
- **CLI task runs**: Kiro CLI sessions executed spec tasks. Their logs are in `docs/kiro-evidence/` (`cli-run-01-core.log`, `cli-run-02-editor-apps.log`, `cli-run-03-polish-docs.log`, `cli-run-04-layout.log`, `cli-run-05-review.log`). Runs 03 and 04 fixed problems found when the built pages were reviewed in a headless browser.
- **Agent hook**: `.kiro/hooks/lint-and-invariants-on-save.kiro.hook`. On save of `flows/*.json` or `core/**/*.js` it asks the agent to run `npm run lint:flows` and `npm run test:invariants` and propose a fix on failure. Recorded run: an `unknown` exit in the dinner flow was pointed at `Stop: Ready`; the hook fired, Kiro reported the L2 leak, proposed restoring the exit, applied it after approval, and the re-triggered hook reported both checks passing. Transcript: `docs/kiro-evidence/hook-run-01.md`.
- **Review 01**: a Kiro CLI review pass before submission, written up in [`docs/kiro-evidence/review-01.md`](docs/kiro-evidence/review-01.md) (log: `cli-run-05-review.log`). It found that the engine could report READY at `Stop: Ready` for a flow that skips a required-fact check, fixed it with tests, and also fixed lost focus after edits in the two apps and missing accessible labels. Nits it left are listed there.

## Provenance

- Concept: the builder.
- Code: built by Kiro from the spec.
- Claude (a non-Kiro AI) assisted with reasoning, drafted `docs/PRD.md`, reviewed the built pages, and operated the Kiro IDE and CLI on the builder's instruction (prompts and approvals). It did not write the application code; it added the GitHub Pages workflow (`.github/workflows/pages.yml`) and the hook transcript export.

## License and third-party

Repository license: MIT (`LICENSE`). Third-party: [Google Blockly](https://github.com/google/blockly), Apache-2.0, bundled in the editor build (including its `media/` assets). Vite, Vitest and fast-check are build and test tools.
