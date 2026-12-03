# Review 01 (pre-submission)

Scope: steering, PRD, spec (requirements, design, tasks), README, `core/`, `editor/`, `apps/`, `flows/`, `fixtures/`, `tests/`, `.github/workflows/pages.yml`. Review by reading code. The pages were not opened in a browser, so the interaction findings come from code reading and are covered by a jsdom unit test only where noted.

Baseline before any change: `npm test` (116 tests), `npm run test:invariants`, `npm run lint:flows` (0 findings) and `npm run build` all passed.

## Acceptance coverage

| Check | Result |
|---|---|
| PRD 8.1 to 8.3, 8.8 (F1 to F7 fixtures) | Covered by `tests/unit/acceptance.test.js` and `fixtures.test.js`. Pass. |
| PRD 8.4 revocation from a complete case, both apps | `applyEdit` builds a new result with `review: null`; dinner candidate is derived from the result on each render. Pass. |
| PRD 8.5 trace evidence, protocol, pack and flow versions | `renderResult` shows them. Pass. |
| PRD 8.6 lint fails an unwired unknown exit | `lint.test.js`. Pass. |
| PRD 8.7 property test | `tests/invariants` and `tests/property`. Pass, but only for flows that pass lint (see F1). |
| Shipped flows: conflict and allergy checked before Stop: Ready | `claim.flow.json` and `dinner.flow.json` check these first. Pass. |

## Findings

### F1 (should-fix, fixed): engine reports READY when a flow skips the check of a required fact
- File: `core/engine/run.js`, `case "Stop_Ready"` (line 156).
- The engine took its status only from the Stop block reached. A flow that fails lint L4 (for example Start, Ask fact with `required: true`, Stop: Ready) returned READY with the required fact UNKNOWN. The editor "Test run" executes whatever is on the canvas, lint-clean or not. Requirements 2.8 and 4.5 say the engine never produces READY while a required fact is unresolved, and the invariant test only covered flows that already passed lint, so it could not catch this.
- Fix: at Stop: Ready the engine checks every required `Ask fact` of the flow. If one is unresolved, status is WAITING_INPUT, and the trace entry says "ready withheld" and lists the facts in `missing` (so Resolve missing input shows them). A matching review record is dropped, so REVIEWED cannot result either. Lint-clean flows never take this branch, so shipped behaviour is unchanged. Three tests added in `tests/unit/engine.test.js`.
- Note: requirement 2.5 ("status solely from the Stop block") is now qualified by this one exception. The header comment of `run.js` states it. The spec text was not edited.

### F2 (should-fix, fixed): a click or Tab right after editing a field loses its target
- Files: `apps/claim/main.js` (the `change` handlers on date, evidence and none-on-record controls, roof photo fields), `apps/dinner/main.js` (pantry, cuisine and allergy controls).
- Each `change` event committed the edit and called `render()`, which rebuilds the whole DOM with `replaceChildren`. `change` fires on blur, so a mouse press on the next button (for example "evidence" or "Declare") could be replaced before its click, and Tab from a field dropped focus to the page body. For keyboard users the date table could not be traversed.
- Fix: new `apps/shared/render.js`. `mount()` restores focus to the control at the same position. `scheduleRender()` runs the rebuild after the current event, and after pointer release when a press is in progress. Both apps use them. `tests/unit/render.test.js` covers focus restore. The deferred-click part is not covered by a test (jsdom has no real pointer sequence) and should be checked once in a browser.

### F3 (should-fix, fixed): form controls without accessible names
- Files: `apps/claim/main.js` (date, evidence, roof, answer, reviewer inputs and the sample select), `apps/dinner/main.js` (allergy name, answer, sample select, allergy radios), `editor/index.html` (fixture select, facts textarea).
- Controls had a placeholder or nothing, so a screen reader announced "edit text" for 8 date fields. Added `aria-label`s, a `fieldset` and `legend` around the allergy radios, `role="alert"` on error messages, `role="status"` on the result status and the editor message areas, and a visible `:focus-visible` outline in `apps/shared/theme.css`.

### F4 (nit, fixed): dead code
- `apps/claim/case.js` `statusLabel` destructured an unused `flow`. `editor/main.js` kept a `highlighted` array that was written and never read. Both removed.

### F5 (nit, left): Resolve missing input records only a typed answer
- File: `apps/shared/resolve-missing-input.js` line 25. Requirement 10.2 allows "a typed answer or a source reference". The control stores the answer with the evidence ref `entered-by-user` and has no separate source-reference field. The claim table has evidence fields for the same facts, so the information can be entered there.

### F6 (nit, left): dinner cuisine select shows "(no preference)" while `preference` is still UNKNOWN
- File: `apps/dinner/main.js` line 35 to 37. The fact is optional, so no status is affected. The select does not distinguish "not answered" from "confirmed none".

### F7 (nit, left): a declared allergy text such as "none" escalates
- Typing "none" in the dinner "declare one" box is KNOWN and escalates to the human reviewer. This is the safe direction and the "none" radio exists. No change.

### F8 (nit, left): build warns about a 693 kB editor chunk
- `vite.config.js`. Blockly is bundled whole. It does not affect correctness. Splitting is optional.

### F9 (nit, left): the claim review-error message is shown above the Result section
- `apps/claim/main.js`. The message for a rejected review (empty reviewer name) appears under the account table, not next to the "Record human review" button. The `role="alert"` added in F3 makes it announced, but a sighted user may not see it.

### F10 (nit, left): `core/lint/l4.js` is an over-approximation
- A path through facts that cannot co-occur could produce a false L4 finding. This errs towards stopping, so it is safe. Not changed.

### README and workflow
- README matches the behaviour checked: commands, fixture table, hook description, run logs 01 to 04. `docs/kiro-evidence/cli-run-05-review.log` is this review's own session log and is not listed in the README.
- `.github/workflows/pages.yml` runs `npm test` (which includes the invariants), `lint:flows` and `build`, then deploys. It has no publication-gate check. The PRD gate item "Builder approval recorded" is still open, and the workflow triggers on push to `main`. Nothing was pushed.

## Checks after the fixes

| Command | Result |
|---|---|
| `npm test` | 15 files, 121 tests, pass |
| `npm run test:invariants` | pass |
| `npm run lint:flows` | 0 findings, exit 0 |
| `npm run build` | pass (chunk-size warning only, F8) |
