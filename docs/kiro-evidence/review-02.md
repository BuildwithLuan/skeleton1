# Review 02: UI and code polish

Scope: second polish pass before submission. The spec behaviour did not change. Checks after the pass: `npm test` (15 files, 150 tests), `npm run test:invariants`, `npm run lint:flows` (0 findings) and `npm run build` all pass. The built pages were opened in headless Chromium (global Playwright, not added to the repo) at 1400x900 and 390x844. No screenshots are committed.

## UI changes

| Change | Why |
|---|---|
| `apps/shared/theme.css` is now the one stylesheet for tokens, controls, cards and badges. The editor loads it and keeps only its layout and Blockly rules in `editor/theme.css`. | The editor and the apps had two copies of the colours and button rules. |
| Claim: one block per source account, one cell per date fact (state tag, date, evidence ref, "None on record", "Evidence"). Cells use a responsive grid. | The old table squeezed four controls into each cell, so the date, evidence ref and checkbox wrapped. |
| Status is a coloured pill in the apps and in the editor Test run. Fact states (KNOWN, ABSENT, UNKNOWN) are small tags. | The editor showed plain bold text. |
| Controls share one height, labels are short ("Flow id", "Version", "Sample", "None on record"), fonts are 14 to 16 px. | Uneven heights and mixed sizes. |
| Editor: the sample select has no empty first option and starts on `claim`. Fixture lists are sorted by number (F8, F9, F10). | The text sort put F10 before F8. `sortFixtures` in `core/model` does the sort for the editor, claim and dinner. |
| Editor on a phone: toolbar wraps, workspace is 65% of the viewport height, Test run and lint go below it. | The fixed two-column layout overflowed by 20 px. |
| Landing page: styles moved out of inline attributes, each card ends with an "Open ..." link. | Clearer first glance. |
| Kept: accessible names, `:focus-visible` outline, connectors, path highlight, `role="alert"` on errors. | Requirement. |

Browser check results: no horizontal page scroll on any of the four pages at either size, no console errors, no wrapped buttons or tags. One bug seen in the first screenshot and fixed: the editor `main` kept the shared `main` rule (980 px, centred, padded), which collapsed the Blockly workspace to zero width. The editor rule is now `body > main`.

## Code changes

- `core/engine/run.js`: `run` split into `prepareFacts`, `ifOutcome`, `unresolvedRequiredFacts`, `settleReview` and a `stop` helper. The three Stop cases no longer repeat the trace-entry code.
- `factIdsOf` now lives in `core/expr/ast.js`; the engine and `core/lint/facts.js` each had a copy.
- New `apps/shared/dom.js` (element builders, text input, error note, sample select, "Resolve missing input" section, status badge) and `apps/shared/start-case.js`. Claim and dinner pages are split into one function per section. The claim and dinner `case.js` files share `startCase` and the evidence-ref default.
- Removed unused exports: `ExprType`, `FactTag`, `STATUS_VALUES`, `RULE_IDS`, `makeCase`, `makeFixture`, `EXIT_COLOR`, `FLOW_TYPES`. Exports used only inside their own file are no longer exported (`isIsoDate`, `MENU`, `literalFromText`, `lintFile`, `STORAGE_KEY`, `serializeFlow`).
- Removed ten empty `.gitkeep` files from directories that now hold code, and stale comments (an outdated `mode "absent"` doc, narrating comments in the editor).
- No debug output or TODOs were found. Comments on three-valued logic, the fail-closed `Stop_Ready` backstop and the safety wording stay.

## Bugs found

- The editor fixture lists were sorted as text (F10 before F8). Fixed with `sortFixtures`; test added in `tests/unit/model.test.js`.
- The editor layout collapse described above (CSS only).

No engine, lint or app-logic bug was found.
