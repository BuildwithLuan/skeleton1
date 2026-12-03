# Kiro work record

## Judge path

1. [Spec and steering](../../.kiro/specs/branchkit/) ([steering](../../.kiro/steering/)): the requirements, design, tasks and standing rules that Kiro worked from.
2. CLI implementation runs: the run 01 and run 02 rows in the timeline below, with logs [cli-run-01-core.log](cli-run-01-core.log) and [cli-run-02-editor-apps.log](cli-run-02-editor-apps.log).
3. [Agent hook run](hook-run-01.md): a broken flow edit, the hook run, and Kiro's repair.
4. [Review 01](review-01.md): Kiro found that READY could be reported while a required fact was missing, and fixed the engine with tests.

This folder records what Kiro did in this repository. Each Kiro session that did work has a transcript in `sessions/`. The CLI runs also have the raw terminal log written by the CLI. All data is synthetic, and no tokens, keys, auth headers or email addresses are included.

How the transcripts were made: they were exported from Kiro's own session logs (`messages.jsonl`, plus `sub-executions/` for spec sub-agents). A transcript has the input prompt, every command with a truncated output, every file edit made through an edit tool, the spec task updates and Kiro's messages. Reasoning entries are not exported. The repository path is shown as `<repo>`, the home directory as `~`, and the local user name as `<user>`. Long commands and outputs are cut at a fixed length and say so.

Times are UTC, taken from the session logs. The `.log` files were last modified at UTC+9 local time, nine hours later.

## Timeline

Spec task numbers refer to `.kiro/specs/branchkit/tasks.md`.

| Date and time (UTC) | Surface | What Kiro did | Spec tasks | Files touched | Transcript | Log |
|---|---|---|---|---|---|---|
| 2026-12-03 01:06 | IDE, spec mode | Wrote the steering files from `docs/PRD.md`. Ran requirements, design and tasks sub-agents. After the PRD changed (Human_Review block removed, REVIEWED made an engine-level acknowledgement, F1 to F7 added), updated steering, requirements, design and tasks in place. | Spec authoring (all tasks created) | `.kiro/steering/*`, `.kiro/specs/branchkit/*` | [steering-and-spec](sessions/20261203-0106-steering-and-spec.md) | none |
| 2026-12-03 02:04 | IDE, spec mode | "Run all required tasks". Ran one sub-agent per task. Tasks 1, 2.1, 2.2 and 3.1 were marked completed. The 3.3 printer sub-agent finished its work. The 3.2 parser sub-agent was interrupted at 03:06 before it reported, so the run stopped there. | 1, 2.1, 2.2, 3.1 (3.3 work done, 3.2 interrupted) | `package.json`, `core/model`, `core/schema`, `core/expr` (AST, Kleene, evaluate, printer), matching tests | [spec-tasks-1-9-run](sessions/20261203-0204-spec-tasks-1-9-run.md) | none |
| 2026-12-03 05:19 | CLI | Task run 01. Found that the parser and printer files existed but `parse` was not exported, added the export and a parser test (3.2, 3.3), and carried on to the checkpoint at task 9: engine, `acknowledge`, `applyEdit`, lint L1 to L5 and its CLI, the readiness-revocation invariant test, the two flows, fixtures F1 to F7. | 3.2, 3.3, 4.x, 5, 6.x, 7.1, 8.x, 9 | `core/engine`, `core/lint`, `core/expr/parse.js`, `flows/`, `fixtures/`, `tests/` | [cli-tasks-3-2-to-9](sessions/20261203-0519-cli-tasks-3-2-to-9.md) | [cli-run-01-core.log](cli-run-01-core.log) |
| 2026-12-03 05:27 | CLI | Task run 02. Built the Blockly editor, the lint panel, Test_Run, Resolve missing input, and the claim and dinner apps. | 10 to 14, 15 (15.1 is optional and was left) | `editor/`, `apps/`, `vite.config.js`, `tests/unit/editor.test.js`, `tests/unit/apps.test.js` | [cli-tasks-10-to-15](sessions/20261203-0527-cli-tasks-10-to-15.md) | [cli-run-02-editor-apps.log](cli-run-02-editor-apps.log) |
| 2026-12-03 05:37 | CLI | Task run 03. Fixed problems a reviewer found in the built pages: editor layout, drawn connector lines, Blockly media, the Stop_Ready trace text and a missing landing page. Then did the polish tasks, the hook file and README. | 16, 17.1, 17.2, 18 | `editor/`, `core/engine/run.js` trace text, `index.html`, `vite.config.js`, `.kiro/hooks/`, `README.md` | [cli-fix-layout-build](sessions/20261203-0537-cli-fix-layout-build.md) | [cli-run-03-polish-docs.log](cli-run-03-polish-docs.log) |
| 2026-12-03 05:42 | CLI | Task run 04. Changed the editor auto-layout to top-to-bottom with a minimum zoom of 0.6 so block text stays readable. | none (reviewer finding) | `editor/storage/flow-model.js`, `editor/main.js`, `editor/connectors/overlay.js`, `tests/unit/editor.test.js` | [cli-fix-autolayout](sessions/20261203-0542-cli-fix-autolayout.md) | [cli-run-04-layout.log](cli-run-04-layout.log) |
| 2026-12-03 05:45 | IDE, agent hook | Hook run, fail then fix. The save of `flows/dinner.flow.json` fired the hook. Lint could not parse the file (stray quote), and the `unknown` exit of `checkPantry` pointed at `Stop: Ready`. Kiro proposed the fix, applied it after approval, and re-ran both checks. | none (hook demonstration) | `flows/dinner.flow.json` | [hook-run-lint-fail-fix](sessions/20261203-0545-hook-run-lint-fail-fix.md) | [hook-run-01.md](hook-run-01.md) |
| 2026-12-03 05:46 | IDE, agent hook | Hook run, pass. The save made by the fix re-fired the hook. Lint reported 0 findings and the invariant test passed. No file changed. | none (hook demonstration) | none | [hook-run-lint-pass](sessions/20261203-0546-hook-run-lint-pass.md) | none |
| 2026-12-03 10:07 | CLI | Review 01 before submission. Read the steering, PRD, spec, README and all code, ran the four checks, wrote the review, and fixed the should-fix findings with tests. | Review of all requirements | `docs/kiro-evidence/review-01.md`, `core/engine/run.js`, `apps/`, `editor/`, `tests/unit/engine.test.js`, `tests/unit/render.test.js` | [cli-review-01](sessions/20261203-1007-cli-review-01.md) | [cli-run-05-review.log](cli-run-05-review.log) |
| 2026-12-03 | CLI | Task run 07. Added three editor samples besides claim and dinner: `release` (numeric condition, ABSENT versus UNKNOWN), `dispatch` (three-source Conflict check) and `venue` (compound `or` expression under Kleene logic). Each has Stop: Escalate and fixtures for WAITING_INPUT, ESCALATED and READY (F8 to F16). The first lint run found L2 and L4 findings in `venue` and `release` (an ABSENT value could pass a numeric comparison, and one unknown exit led to ready). Kiro added `is KNOWN` guards and re-wired the exit until lint was clean. It also made the editor fixture list show only the loaded sample, and extended the fixtures, lint and editor tests. | none (extension request) | `flows/{release,dispatch,venue}.flow.json`, `fixtures/{release,dispatch,venue}/`, `editor/main.js`, `editor/testrun/index.js`, `tests/unit/{fixtures,lint,editor}.test.js`, `README.md` | none | [cli-run-07-samples.log](cli-run-07-samples.log) |
| 2026-12-03 10:57 | CLI | Push check run 08. Ran a `git push` dry run to the project remote to verify Kiro can publish. The dry run printed `Everything up-to-date` with exit code 0, and remote `main` matched local `main`. No real push, and no change to git config or remotes. | none (publication check) | none | none | [cli-run-08-push-check.log](cli-run-08-push-check.log) |
| 2026-12-03 11:05 | CLI | Push run 09. Committed the push-check row and log on `main` and pushed them, on the builder's instruction. | none (publication) | none | none | [cli-run-09-push.log](cli-run-09-push.log) |
| 2026-12-03 11:20 | CLI | Polish pass 02, run 10. Reworked the layout of the landing page, editor, claim and dinner pages, removed dead exports and duplicated code, split the engine `run` function, and checked the built pages in headless Chromium at 1400x900 and 390x844. Written up in [review-02.md](review-02.md). No push. | `core/`, `editor/`, `apps/`, `tests/` | none | none | [cli-run-10-polish2.log](cli-run-10-polish2.log) |
| 2026-12-03 | CLI | CI run 11. Moved the Pages workflow actions to their Node 24 releases (checkout v7, setup-node v7, configure-pages v6, upload-pages-artifact v5, deploy-pages v5). Build still uses Node 22. Committed as `3fa3dfa`, now on `main`. | `.github/workflows/pages.yml` | none | none | [cli-run-11-ci-node24.log](cli-run-11-ci-node24.log) |
| 2026-12-03 | CLI | Push run 12. Pushed four commits to `main` (UI polish, code cleanup, evidence review 02, CI Node 24), `f9feffb..3fa3dfa`. No force push and no config change. | none (publication) | none | none | [cli-run-12-push.log](cli-run-12-push.log) |
| 2026-12-03 | CLI | Docs run 13. Documentation pass after an outside review: README try-it links and accurate hook account, PRD planning note, judge path and timeline rows here. No code changes. | none (documentation) | `README.md`, `docs/PRD.md`, `docs/kiro-evidence/README.md` | none | [cli-run-13-docs.log](cli-run-13-docs.log) |
| 2026-12-03 | CLI | Docs run 15. Documentation only: corrected the provenance statement in the PRD (there was no earlier prototype), aligned the README hook and property-test accounts with the records, marked the PRD plan and checklist as historical notes, and reordered this file. No code, flow, test or `.kiro/` changes. | none (documentation) | `README.md`, `docs/PRD.md`, `docs/kiro-evidence/README.md` | none | none |

### Sessions listed but not exported

| Date and time (UTC) | Surface | Session | Reason |
|---|---|---|---|
| 2026-12-03 10:13 | CLI | "Document Kiro Session Evidence And Commit" | This is the session that wrote this folder and made the commits. It was still running when the export was made, so its log is incomplete. Its terminal log is [cli-run-06-evidence.log](cli-run-06-evidence.log). |

No other session in the workspace log was empty or cancelled without work.

Note on `cli-run-14-push.log`: its last line says the log "is untracked and was not committed or pushed". That was true when the run ended. The log was committed later, in `d92ab78`.

Note on the steering-and-spec transcript: [steering-and-spec](sessions/20261203-0106-steering-and-spec.md) mentions "seven prototype scenarios" because an earlier PRD sentence said so. That sentence was wrong and has been corrected in `docs/PRD.md`: there was no earlier prototype. As the transcript itself records, Kiro derived fixtures F1 to F7 from PRD section 8.

## How the pieces fit together

1. **Steering** (`.kiro/steering/product.md`, `blocks.md`, `safety.md`) holds the standing rules: product purpose and non-goals, the block set, the expression grammar and lint rules L1 to L5, and the safety rules. The CLI and hook sessions list the three files in their context at the start of each turn.
2. **Spec** (`.kiro/specs/branchkit/`) turns the PRD and steering into requirements, design and an ordered task list. The IDE spec session wrote it and then updated it when the PRD changed. The IDE spec run and CLI runs 01 to 03 executed those tasks. The CLI runs ticked them off in `tasks.md`.
3. **CLI runs** continued the task list non-interactively, with the same steering and spec as input. Runs 03 and 04 fixed problems found when the built pages were viewed in a headless browser.
4. **Hook** (`.kiro/hooks/lint-and-invariants-on-save.kiro.hook`) guards the two areas where a mistake would let an UNKNOWN fact through: `flows/*.json` and `core/**/*.js`. On save it runs `npm run lint:flows` and `npm run test:invariants`. The recorded run shows it catching a flow edit, and the fix being checked by the next hook run.
5. **Review 01** (`review-01.md`, session `20261203-1007-cli-review-01.md`) is a read-only review pass over everything above, followed by fixes. It found a gap that the invariant test could not see, because that test only generates flows that already pass lint. The engine fix closes it, and the review finishes with all four checks passing.

## Review 01 findings that were fixed

Full text, with the nits that were left, is in [review-01.md](review-01.md).

| Finding | Severity | Fix |
|---|---|---|
| F1: the engine reported READY at `Stop: Ready` even when a required fact was UNKNOWN, if the flow skipped the check (a flow that fails lint L4, which the editor "Test run" can still execute) | should-fix | `core/engine/run.js`: at `Stop: Ready` the engine checks every required Ask fact. If one is unresolved the status is WAITING_INPUT, the trace says "ready withheld" and lists the missing facts, and a review record is dropped. Three tests in `tests/unit/engine.test.js`. |
| F2: a click or Tab right after editing a field was lost, because the `change` handler rebuilt the whole page | should-fix | New `apps/shared/render.js` (`mount`, `scheduleRender`) restores focus and delays the rebuild until the pointer is released. Both apps use it. `tests/unit/render.test.js` covers focus restore. The delayed click needs one manual browser check. |
| F3: form controls had no accessible names | should-fix | `aria-label`s on the claim, dinner and editor controls, a `fieldset` and `legend` for the allergy radios, `role="alert"` on errors, `role="status"` on status areas, and a `:focus-visible` outline. |
| F4: dead code (an unused `flow` in `apps/claim/case.js`, an unused `highlighted` array in `editor/main.js`) | nit | Removed. |

Checks after the fixes: `npm test` (15 files, 121 tests), `npm run test:invariants`, `npm run lint:flows` (0 findings) and `npm run build` all pass.
