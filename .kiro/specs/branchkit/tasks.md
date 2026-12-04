# Implementation Plan: BranchKit

## Overview

The implementation language is JavaScript (plain ES modules, Node 22), as stated in the design. Tasks follow PRD section 10: phase 2 (`core/`: schema, expression parser, engine, lint, invariant and property tests), phase 4 (block editor and Test_Run highlighting), phase 5 (`apps/claim`, `apps/dinner`), and phase 7 (README, static build check). PRD phases 0, 1, 3 and 6 are not tasks. Project scaffolding (package.json, Vite, fast-check) is the first task because phase 2 needs it.

Each task is sized to be finished and tested on its own. Property tests use fast-check and are optional sub-tasks, one per design property. `core/` never imports from `editor/` or `apps/`.

## Tasks

- [x] 1. Set up project scaffolding
  - Create `package.json` (ES modules, Node 22 engine) with dependencies Vite, Blockly and dev dependencies fast-check and a test runner (Vitest)
  - Add npm scripts `dev:claim`, `dev:dinner`, `dev:editor`, `build`, `test`, `test:invariants`, `lint:flows` (the `lint:flows` and `test:invariants` targets may point to files created in later tasks)
  - Create the directory skeleton from the design (`core/{schema,expr,engine,lint,model}`, `editor/`, `apps/{claim,dinner,shared}`, `flows/`, `fixtures/{claim,dinner}`, `tests/{unit,property,invariants}`), a Vite config placeholder with one entry per UI, `.gitignore`, and the MIT `LICENSE`
  - Add a trivial passing smoke test so `npm test` runs
  - _Requirements: 11.10_

- [x] 2. Implement core model and schema validation
  - [x] 2.1 Define shared model types and constructors in `core/model/`
    - JSDoc typedefs and small factory helpers for Flow, Block, Fact (tagged union KNOWN/ABSENT/UNKNOWN), Case, EngineResult, TraceEntry, Finding, Review_Record, Literal, Fixture
    - Export the constant `protocol = "branch/0.1"` and the Status values
    - _Requirements: 1.1, 1.2, 1.3_

  - [x] 2.2 Implement the Flow schema validator in `core/schema/`
    - `validateFlow(json)` returns a result that carries either a Flow or an error naming the first invalid field path
    - Check each Block type's required fields and exit names (Start `next`; Ask_Fact `next`; If `yes/no/unknown`; Conflict_Check `agree/conflict/unknown`; Stop blocks have no exits; Stop_Escalate carries a `handoffTarget`)
    - Treat an unparseable `If.expression` as a schema error (when non-empty)
    - Allow unwired exits to be representable but flagged by Lint, not by the schema (use a documented sentinel such as `null`)
    - _Requirements: 1.7, 1.8, 5.1, 5.2, 5.3, 5.4, 5.5, 5.15_

  - [ ]* 2.3 Write property test for the schema gate
    - **Property 2: Schema gate on execution**
    - **Validates: Requirements 1.7, 1.8**

  - [ ]* 2.4 Create shared fast-check arbitraries for facts, cases and flows
    - `tests/property/arbitraries/` with `arbitraryFact`, `arbitraryCase`, `arbitraryFlow` (biased to lint-passing structures) and `arbitraryEditSequence`
    - _Requirements: 11.7_

- [x] 3. Implement the expression language
  - [x] 3.1 Implement the AST, Kleene tables and evaluator in `core/expr/`
    - AST node kinds mirroring the grammar (And, Or, Not, IsState, Compare, Contains) with typed literals (number, string, date, boolean)
    - Table-driven `kleeneAnd`, `kleeneOr`, `kleeneNot` independent of the AST walker
    - `evaluate(expr, facts)` returns `true`, `false` or `unknown`; Compare and Contains on an UNKNOWN fact give `unknown`; `is KNOWN/ABSENT/UNKNOWN` terms never give `unknown`
    - _Requirements: 5.9, 5.10, 5.11_

  - [x] 3.2 Implement the Expression_Parser in `core/expr/`
    - Parse the grammar (`and`/`or` chains, `not`, parentheses, `is` terms, comparison operators, `contains`)
    - Parse literals: number, double-quoted string, `YYYY-MM-DD` date, `true`, `false`
    - Return a syntax tree, or an error with the character position of the first invalid token
    - _Requirements: 5.6, 5.7, 5.8, 5.15_

  - [x] 3.3 Implement the Expression_Printer in `core/expr/`
    - Total function over the AST that emits grammar-conforming text, adding parentheses where needed to preserve tree structure
    - _Requirements: 5.16_

  - [x]* 3.4 Create expression arbitraries
    - `arbitraryExpr` (AST), `arbitraryExprText` corpus, and a grammar-breaking mutator in `tests/property/arbitraries/`
    - _Requirements: 5.17, 5.18_

  - [x]* 3.5 Write property test for Kleene combinators
    - **Property 12: Kleene combinators match the three-valued truth table**
    - **Validates: Requirements 5.11**

  - [x]* 3.6 Write property test for UNKNOWN handling in terms
    - **Property 11: UNKNOWN facts make comparison/contains terms unknown, never state-check terms**
    - **Validates: Requirements 5.9, 5.10**

  - [x]* 3.7 Write property test for tree-first round-trip
    - **Property 14: Expression round-trip (tree-first)**
    - **Validates: Requirements 5.17**

  - [x]* 3.8 Write property test for text-first round-trip
    - **Property 15: Expression round-trip (text-first)**
    - **Validates: Requirements 5.18**

  - [x]* 3.9 Write property test for invalid text rejection
    - **Property 16: Invalid expression text is rejected with position**
    - **Validates: Requirements 5.15**

- [x] 4. Implement the engine
  - [x] 4.1 Implement `run` in `core/engine/`
    - Pure function `run(flow, facts, context)` with context `{ packId, packVersion, inputRevision, review? }`
    - Reject Flows that fail `validateFlow` with the field error; do not execute them
    - Graph walk from Start: Ask_Fact (requirement satisfaction by `(state, absentAllowed)`), If (via `core/expr`), Conflict_Check (agree / conflict / unknown across sources), and the three Stop blocks
    - Status comes only from the reached Stop block: Stop_Escalate gives ESCALATED (the safety flag), Stop_Request_Input gives WAITING_INPUT and lists missing Fact ids, Stop_Ready gives READY; no separate status-precedence function
    - Carry a supplied Review_Record forward only when its `inputRevision`, `packVersion` and `flowVersion` equal the current Case's values, otherwise set `review` to null; `run` never produces REVIEWED from a walk
    - Build one Trace entry per visited Block with `blockId`, `ruleId`, `exit`, `reason`, `evidenceRefs`; return the full State Contract shape
    - Add a small unit test file covering one example per Block type
    - _Requirements: 1.1, 1.2, 1.4, 1.5, 1.6, 1.7, 1.8, 2.1, 2.2, 2.3, 2.4, 2.5, 2.7, 2.8, 5.12, 5.13, 5.14_

  - [x] 4.2 Implement `acknowledge` in `core/engine/`
    - The only producer of REVIEWED: transition READY to REVIEWED and set `review` to `{ acknowledgedBy, inputRevision, packVersion, flowVersion }` using the current values
    - Reject (tagged error, result unchanged) when Status is not READY or `acknowledgedBy` is empty
    - Expose a label stating that REVIEWED is a record of review, not a decision
    - _Requirements: 3.1, 3.2, 3.3, 3.4_

  - [x] 4.3 Implement `applyEdit` in `core/engine/`
    - Single atomic entry point: increment `inputRevision` (so any earlier Review_Record can no longer match and `review` is null), re-run the Flow, and return a wholly new result
    - Never mutate the prior result; if construction throws, the caller keeps the prior result
    - _Requirements: 4.1, 4.2, 4.3, 4.5, 4.6_

  - [ ]* 4.4 Write property test for result shape and fact tagging
    - **Property 1: Result shape and fact tagging**
    - **Validates: Requirements 1.1, 1.2, 1.3**

  - [x]* 4.5 Write property test for determinism
    - **Property 3: Determinism**
    - **Validates: Requirements 1.6**

  - [ ]* 4.6 Write property test for absentAllowed
    - **Property 4: Required-fact satisfaction depends on absentAllowed**
    - **Validates: Requirements 1.4, 1.5**

  - [ ]* 4.7 Write property test for status from the reached Stop block
    - **Property 5: Status is the reached Stop block**
    - Include the shipped claim and dinner flows: a conflicting date of loss or a declared allergy reaches Stop_Escalate before any Stop_Ready
    - **Validates: Requirements 2.1, 2.2, 2.3, 2.5, 2.6**

  - [ ]* 4.8 Write property test for trace completeness
    - **Property 6: Trace completeness**
    - **Validates: Requirements 2.7**

  - [x]* 4.9 Write property test for If and Conflict_Check routing
    - **Property 13: If and Conflict_Check exit routing**
    - **Validates: Requirements 5.12, 5.13, 5.14**

  - [ ]* 4.10 Write property test for acknowledgement gating
    - **Property 9: Acknowledgement gating**
    - **Validates: Requirements 3.1, 3.2, 3.3**

  - [ ]* 4.11 Write property test for review record survival
    - **Property 10: Review record survival**
    - **Validates: Requirements 2.4, 3.1, 4.2**

  - [ ]* 4.12 Write property test for edit atomicity
    - **Property 8: Edit atomicity**
    - **Validates: Requirements 4.1, 4.2**

- [x] 5. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Implement Lint rules L1-L5
  - [x] 6.1 Implement graph traversal helpers and rule L5 in `core/lint/`
    - Fixed-order traversal from Start in declaration order (no unordered iteration), path enumeration with cycle handling, reachability
    - L5: not exactly one Start, unreachable Blocks, paths that do not end in a Stop Block
    - Each rule returns `Finding[]` with `ruleId`, `blockId`, `message`, `suggestedFix`
    - _Requirements: 6.5, 6.6, 6.7, 6.8_

  - [x] 6.2 Implement rule L1 in `core/lint/`
    - Report each If or Conflict_Check Block with an unwired exit
    - _Requirements: 6.1, 6.8_

  - [x] 6.3 Implement rule L2 in `core/lint/`
    - Report each path from an `unknown` exit that reaches a Stop_Ready block
    - _Requirements: 6.2, 6.8_

  - [x] 6.4 Implement rule L3 in `core/lint/`
    - Use `core/expr` to collect fact ids in each If expression and Conflict_Check; report ids no Ask_Fact declares
    - _Requirements: 6.3, 6.8_

  - [x] 6.5 Implement rule L4 in `core/lint/`
    - Report each Required_Fact that some path to Stop_Ready does not check beforehand
    - _Requirements: 6.4, 6.8_

  - [x] 6.6 Implement the `lint` aggregator and CLI
    - `lint(flow)` concatenates findings in order L1, L2, L3, L4, L5 and is deterministic
    - `bin/lint-flows.js` runs over every file in `flows/`, validates schema first (schema failure is reported separately), prints machine-readable JSON findings, and sets a non-zero exit code if any Finding exists
    - Wire `npm run lint:flows`
    - _Requirements: 6.8, 6.9, 6.10, 6.11, 6.12_

  - [ ]* 6.7 Create flow-with-gap arbitraries
    - `arbitraryFlowWithGap` mutator that unwires one exit, removes a required-fact check, or detaches a block, in `tests/property/arbitraries/`
    - _Requirements: 6.1, 6.2, 6.4, 6.5, 6.6, 6.7_

  - [x]* 6.8 Write property test for L1
    - **Property 17: Lint rule L1 - unwired exits**
    - **Validates: Requirements 6.1**

  - [x] 6.9 Write property test for L2
    - **Property 18: Lint rule L2 - leaking unknown paths**
    - **Validates: Requirements 6.2**

  - [x]* 6.10 Write property test for L3
    - **Property 19: Lint rule L3 - undeclared facts**
    - **Validates: Requirements 6.3**

  - [ ]* 6.11 Write property test for L4
    - **Property 20: Lint rule L4 - unchecked required facts before Stop_Ready**
    - **Validates: Requirements 6.4**

  - [x]* 6.12 Write property test for L5
    - **Property 21: Lint rule L5 - structural well-formedness**
    - **Validates: Requirements 6.5, 6.6, 6.7**

  - [x]* 6.13 Write property test for lint determinism and exit code
    - **Property 22: Lint determinism and exit code correspondence**
    - **Validates: Requirements 6.9, 6.10, 6.11**

  - [ ]* 6.14 Write unit test for the unwired-unknown-exit scenario
    - A flow with an unwired `unknown` exit fails lint; the same flow passes after the exit is wired to a Stop_Request_Input block
    - _Requirements: 11.6_

- [x] 7. Implement the invariant suite
  - [x] 7.1 Write the readiness-revocation invariant test
    - **Property 7: The central readiness-revocation invariant**
    - In `tests/invariants/`, generate random Flows that pass Lint, random Facts and random edit sequences; assert no READY or REVIEWED while a Required_Fact is unresolved; use a higher run count than other property tests; wired to `npm run test:invariants`
    - **Validates: Requirements 2.8, 4.3, 4.4, 4.5, 11.4, 11.7**

- [x] 8. Create flows and fixtures
  - [x] 8.1 Author `flows/claim.flow.json`
    - Ask_Fact blocks for date of loss, roof photo and per-account dates; Conflict_Check on date of loss across accounts only; Stop_Request_Input, Stop_Escalate (senior-adjuster target) and Stop_Ready; all `unknown` exits wired to Stop_Request_Input
    - The date-of-loss Conflict_Check (conflict exit to Stop_Escalate) and all other escalation checks come before any path can reach Stop_Ready
    - Must pass `npm run lint:flows`
    - _Requirements: 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 2.6, 6.12_

  - [x] 8.2 Author `flows/dinner.flow.json`
    - Allergy Ask_Fact (required, `absentAllowed` true) starting UNKNOWN, routed to Stop_Request_Input; a declared allergy (KNOWN) routes to Stop_Escalate with `handoffTarget` "human reviewer"; ABSENT allergy and complete facts reach Stop_Ready, which the Dinner_App treats as the Candidate point
    - The declared-allergy check comes before any path can reach Stop_Ready
    - Must pass `npm run lint:flows`
    - _Requirements: 9.2, 9.3, 9.4, 9.5, 9.6, 2.6, 6.12_

  - [x] 8.3 Create synthetic fixtures in `fixtures/`
    - Create the seven Fixtures F1-F7 (PRD section 8 item 8), each with `expectedStatus`:
    - F1: Claim_App, date of loss UNKNOWN, WAITING_INPUT
    - F2: Claim_App, roof photo UNKNOWN, WAITING_INPUT
    - F3: Claim_App, two Source_Accounts with different dates of loss, ESCALATED
    - F4: Claim_App, same date of loss, different inspection and reporting dates, all Required_Facts complete, READY
    - F5: Dinner_App, allergies UNKNOWN, WAITING_INPUT, no Candidate
    - F6: Dinner_App, allergy declared, ESCALATED with Handoff_Target "human reviewer", no Candidate
    - F7: Dinner_App, allergies ABSENT and all Required_Facts complete, READY, Candidate shown
    - Synthetic data only
    - _Requirements: 11.8, 8.12_

  - [x] 8.4 Write the fixture test
    - Each of the seven Fixtures run through the Engine produces its `expectedStatus`
    - _Requirements: 11.9_

  - [x] 8.5 Write engine-level acceptance tests
    - Missing loss date gives WAITING_INPUT; conflicting loss dates give ESCALATED while differing inspection or reporting dates alone do not; unknown, declared and ABSENT allergy outcomes; trace evidence and reason present; result records `protocol`, `packVersion`, `flowVersion`
    - _Requirements: 11.1, 11.2, 11.3, 11.5_

- [x] 9. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 10. Implement the block editor
  - [x] 10.1 Create the editor entry point and Blockly block definitions in `editor/blocks/`
    - Vite entry and HTML page; Blockly workspace
    - Definitions for Start, Ask_Fact, If, Conflict_Check and the three Stop blocks with their required exits
    - Distinct colors on If and Conflict_Check exits; ghost icon on the `unknown` exit (light Halloween theme)
    - _Requirements: 7.5, 7.6, 5.1, 5.2, 5.3, 5.4, 5.5_

  - [x] 10.2 Implement Flow JSON and workspace conversion in `editor/storage/`
    - `workspaceToFlow` and `flowToWorkspace`, used by export, storage and Test_Run so all exercise the same Flow JSON
    - _Requirements: 7.1_

  - [x] 10.3 Implement export, import and browser storage in `editor/storage/`
    - Export to a Flow JSON file; import validates with `core/schema` first; on failure show an error and keep the current Flow
    - Save and restore through browser storage using the same validated format
    - _Requirements: 7.1, 7.2, 7.3_

  - [x] 10.4 Add the If block text fields and approval action in `editor/blocks/`
    - Separate fields for plain-words condition and approved Expression
    - Approve action validates with `core/expr.parse`, writes the approved field only on approval and on parse success, and shows the parse error inline otherwise
    - Conversion of plain words to an expression is done by Kiro at authoring time; no model call is added to the editor
    - _Requirements: 7.7, 7.8, 7.9_

  - [x] 10.5 Implement Test_Run in `editor/testrun/`
    - Run `core/engine.run` on the exported Flow with a chosen Fixture or typed facts
    - Highlight each block whose `blockId` appears in the Trace; render the Trace beside the Flow
    - _Requirements: 7.10_

  - [x] 10.6 Implement the lint panel in `editor/lintpanel/`
    - Re-run `core/lint.lint` on each Flow change, list Findings, and focus the block named by `blockId` when a Finding is selected
    - _Requirements: 7.11, 7.12_

  - [x] 10.7 Wire the editor page together
    - Connect toolbar (export, import, save, restore), If-field approval, Test_Run panel and lint panel into the editor entry; confirm `npm run dev:editor` serves it as a static build with no server
    - _Requirements: 7.1, 7.2, 7.10, 7.11, 7.12, 7.13_

  - [ ]* 10.8 Write property test for export/import round-trip
    - **Property 23: Block_Editor export/import round-trip**
    - **Validates: Requirements 7.1, 7.3, 7.4**

  - [ ]* 10.9 Write property test for browser-storage round-trip
    - **Property 24: Browser-storage round-trip**
    - Use an in-memory storage stub
    - **Validates: Requirements 7.2**

  - [ ]* 10.10 Write property test for expression approval gating
    - **Property 25: Expression approval gating**
    - **Validates: Requirements 7.8, 7.9**

  - [ ]* 10.11 Write property test for Test_Run highlighting
    - **Property 26: Test_Run highlighting matches trace**
    - **Validates: Requirements 7.10**

  - [ ]* 10.12 Write editor unit tests
    - Block shape (three exits, ghost icon on `unknown`), field presence on If, lint-panel focus wiring
    - _Requirements: 7.5, 7.6, 7.7, 7.11, 7.12_

- [x] 11. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 12. Implement shared app parts
  - [x] 12.1 Implement Resolve_Missing_Input in `apps/shared/`
    - `listOutstanding(result)` reads the missing Fact ids from the Stop_Request_Input entry
    - `submit(result, factId, value)` rejects empty or whitespace-only answers (Fact unchanged, error returned) and otherwise calls `core/engine.applyEdit`
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5_

  - [x] 12.2 Implement the shared result display in `apps/shared/`
    - Render `protocol`, `packVersion`, `flowVersion`, status, and the Trace with reason (and evidence where present)
    - _Requirements: 8.10, 8.11, 9.7, 9.8_

  - [ ]* 12.3 Write property test for outstanding requests
    - **Property 32: Outstanding requests match missing facts**
    - **Validates: Requirements 10.1**

  - [ ]* 12.4 Write property test for submission effects
    - **Property 33: Resolve_Missing_Input submission effects**
    - **Validates: Requirements 10.2, 10.3, 10.4**

- [x] 13. Implement apps/claim
  - [x] 13.1 Implement the claim case mapping in `apps/claim/`
    - Case store with `inputRevision`; derive per-account facts (date of loss, inspection date, reporting date, with evidence refs) and Conflict_Check inputs from the Source_Account table
    - All state changes go through `core/engine.applyEdit`; no flow-interpretation logic in the app
    - _Requirements: 8.2, 8.5, 8.6_

  - [x] 13.2 Build the claim page in `apps/claim/`
    - Source-account table with separate date columns and evidence refs; status display, shared trace and version display; READY labelled "Investigation checklist ready"
    - Synthetic sample data only; no eligibility, coverage, payout or fraud output
    - _Requirements: 8.1, 8.9, 8.10, 8.11, 8.12, 8.13_

  - [x] 13.3 Add the Evidence_Drawer and Handoff_Preview in `apps/claim/`
    - Drawer lists exactly the evidence refs of a selected Fact; handoff preview appears on ESCALATED and names the senior-adjuster target from the Trace
    - _Requirements: 8.7, 8.8_

  - [x] 13.4 Wire Resolve_Missing_Input into the claim page
    - Show outstanding requests for missing date of loss and roof photo, and resume the same Case on submission
    - Confirm `npm run dev:claim` serves the page
    - _Requirements: 8.3, 8.4, 10.1, 10.2, 10.3_

  - [ ]* 13.5 Write property test for claim required-fact requests
    - **Property 27: Claim required-fact requests**
    - **Validates: Requirements 8.3, 8.4**

  - [ ]* 13.6 Write property test for date-of-loss specific conflict
    - **Property 28: Claim conflict is specific to date of loss**
    - **Validates: Requirements 8.5, 8.6**

  - [ ]* 13.7 Write property test for handoff preview
    - **Property 29: Handoff preview on escalation**
    - **Validates: Requirements 8.7**

  - [ ]* 13.8 Write property test for evidence drawer
    - **Property 30: Evidence drawer completeness**
    - **Validates: Requirements 8.8**

  - [ ]* 13.9 Write claim unit tests
    - Fixed label "Investigation checklist ready", display of protocol and versions, absence of decision outputs
    - _Requirements: 8.9, 8.11, 8.13_

- [x] 14. Implement apps/dinner
  - [x] 14.1 Implement the dinner case mapping in `apps/dinner/`
    - Case store starting with the allergy fact UNKNOWN; map pantry and preference inputs to facts; all changes go through `core/engine.applyEdit`
    - Candidate derived only from `EngineResult.status` READY and the Flow's Stop_Ready entry in the Trace, never from client-side allergy logic
    - _Requirements: 9.2, 9.3, 9.4, 9.6_

  - [x] 14.2 Build the dinner page in `apps/dinner/`
    - Pantry entry and preference controls, allergy control (unknown, none, declared), status display, shared trace and version display, human-review handoff message for a declared allergy
    - No food-safety assurance wording
    - _Requirements: 9.1, 9.5, 9.7, 9.8, 9.9_

  - [x] 14.3 Wire Resolve_Missing_Input into the dinner page
    - Remove the displayed Candidate in the same update when any Required_Fact becomes UNKNOWN
    - Confirm `npm run dev:dinner` serves the page
    - _Requirements: 4.4, 10.1, 10.2, 10.3_

  - [ ]* 14.4 Write property test for candidate gating
    - **Property 31: Dinner candidate gating by allergy state**
    - **Validates: Requirements 9.4, 9.5, 9.6**

  - [ ]* 14.5 Write dinner unit tests
    - Initial allergy state UNKNOWN, absence of food-safety wording, display of protocol and versions
    - _Requirements: 9.3, 9.8, 9.9_

- [x] 15. Cross-app acceptance
  - [ ]* 15.1 Write the cross-app revocation acceptance test
    - From a complete Case in each app, setting a required Fact to UNKNOWN revokes READY and REVIEWED immediately, and the dinner Candidate is removed
    - _Requirements: 11.4, 4.3, 4.4_

- [x] 16. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 17. Finalize build and documentation
  - [x] 17.1 Finalize the Vite static build
    - Multi-entry config producing static outputs for editor, claim and dinner, with a configurable base path for GitHub Pages; `npm run build` succeeds
    - _Requirements: 7.13, 11.10_

  - [x] 17.2 Write README and third-party notices
    - README: prerequisites, install, launching the editor and both apps, `npm test`, `npm run test:invariants`, `npm run lint:flows`, fixture walkthrough, limitations and non-goals, provenance
    - List Blockly (Apache-2.0) as third-party; state the MIT repository license; mention only Kiro features that actually ran
    - _Requirements: 11.10_

  - [x]* 17.3 Write a static build smoke test
    - After `npm run build`, assert that the output contains HTML entries for editor, claim and dinner and that no server-only files are required
    - _Requirements: 7.13_

- [x] 18. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 19. Post-review fixes (fix plan of the final review, groups G2 to G10)
  - [x] 19.1 Printer writes plain decimal numbers (G2 print bug)
    - `print` expands exponent notation, prints `-0` as `-0` and throws RangeError for NaN and Infinity; unit tests with the reproductions `1e21` and `1e-7`
    - _Requirements: 5.16, 5.19, 5.20_

  - [x] 19.2 Round-trip properties over the full finite number range (G2)
    - Properties 14 and 15 with the number arbitrary widened to all finite doubles; Property 15 compares the parsed text with the tree the text was generated from
    - _Requirements: 5.17, 5.18, 5.19_

  - [x] 19.3 Properties 3, 22, 13, 17, 19 and 21 (G2)
    - Engine determinism, lint determinism and exit codes, exit routing, L1, L3 and L5 (acyclic) properties; each checked with a mutation run recorded outside the repository
    - _Requirements: 1.6, 5.12, 5.13, 5.14, 6.1, 6.3, 6.5, 6.6, 6.7, 6.9, 6.10, 6.11_

  - [x] 19.4 Align spec text with the code (G5)
    - Requirement 2.5 and Property 5 state the Stop_Ready backstop; the design Flow type lists the optional `conditionText` of If blocks
    - _Requirements: 2.5, 2.8, 7.4, 7.7_

  - [x] 19.5 Text-to-expression session (G3)
    - Plain-words conditions converted to grammar text by Kiro in a recorded session and saved only after approval
    - _Requirements: 7.7, 7.8, 7.9_

  - [x] 19.6 Gap-finder agent, gapped sample flow, second hook and steering mode (G4)
    - _Requirements: 6.1, 6.2, 6.8, 11.6_

  - [x] 19.7 L5 detects cycles (G6)
    - Iterative colouring depth-first search; a Finding with ruleId L5 names a block on the cycle
    - _Requirements: 6.13_

  - [x] 19.8 Fact identifiers are ordinary keys (G7-1)
    - Prototype-less fact maps, own-property lookups, no Proxy, prototype-less blocks map in schema validation
    - _Requirements: 1.9_

  - [x] 19.9 One calendar-date check shared by parser, apps and editor (G7-2)
    - _Requirements: 5.8, 10.6_

  - [x] 19.10 Path containment check for the dev server media route (G7-3)
    - _Requirements: 7.13_

  - [x] 19.11 Editor and app polish (G8)
    - Demo path hint, stable status region, keyboard limits documented
    - _Requirements: 7.13, 11.10_

  - [ ] 19.12 Smaller Blockly import and Content-Security-Policy (G9, G10)
    - _Requirements: 7.13_

  - [x] 19.13 Final documents, figures and evidence (G11, G12)
    - _Requirements: 11.10_

  - [x] 19.14 "New" button and build-your-own hint
    - _Requirements: 7.14, 7.15, 7.16_

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- Four test sub-tasks are required and carry no `*`: 6.9 (Lint L2 property test), 7.1 (readiness-revocation invariant), 8.4 (fixture test) and 8.5 (engine acceptance tests)
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties; unit tests validate examples and edge cases
- PRD phases 3 (usage measurement) and 6 (hook demo) are not coding tasks and are excluded

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1"] },
    { "id": 2, "tasks": ["2.2", "2.4"] },
    { "id": 3, "tasks": ["2.3", "3.1"] },
    { "id": 4, "tasks": ["3.2", "3.3", "3.4", "3.5"] },
    { "id": 5, "tasks": ["3.6", "3.7", "3.8", "3.9", "4.1"] },
    { "id": 6, "tasks": ["4.2", "4.3"] },
    { "id": 7, "tasks": ["4.4", "4.5", "4.6", "4.7", "4.8", "4.9", "4.10", "4.11", "4.12"] },
    { "id": 8, "tasks": ["5"] },
    { "id": 9, "tasks": ["6.1", "6.2"] },
    { "id": 10, "tasks": ["6.3", "6.4", "6.5", "6.7"] },
    { "id": 11, "tasks": ["6.6"] },
    { "id": 12, "tasks": ["6.8", "6.9", "6.10", "6.11", "6.12", "6.13", "6.14"] },
    { "id": 13, "tasks": ["7.1"] },
    { "id": 14, "tasks": ["8.1", "8.2"] },
    { "id": 15, "tasks": ["8.3"] },
    { "id": 16, "tasks": ["8.4", "8.5"] },
    { "id": 17, "tasks": ["9"] },
    { "id": 18, "tasks": ["10.1"] },
    { "id": 19, "tasks": ["10.2", "10.4"] },
    { "id": 20, "tasks": ["10.3", "10.5", "10.6", "10.10"] },
    { "id": 21, "tasks": ["10.7", "10.8", "10.9", "10.11"] },
    { "id": 22, "tasks": ["10.12"] },
    { "id": 23, "tasks": ["11"] },
    { "id": 24, "tasks": ["12.1", "12.2"] },
    { "id": 25, "tasks": ["12.3", "12.4"] },
    { "id": 26, "tasks": ["13.1", "14.1"] },
    { "id": 27, "tasks": ["13.2", "14.2"] },
    { "id": 28, "tasks": ["13.3", "14.3"] },
    { "id": 29, "tasks": ["13.4"] },
    { "id": 30, "tasks": ["13.5", "13.6", "13.7", "13.8", "13.9", "14.4", "14.5"] },
    { "id": 31, "tasks": ["15.1"] },
    { "id": 32, "tasks": ["16"] },
    { "id": 33, "tasks": ["17.1", "17.2"] },
    { "id": 34, "tasks": ["17.3"] },
    { "id": 35, "tasks": ["18"] },
    { "id": 36, "tasks": ["19.1", "19.4", "19.7", "19.8", "19.9", "19.10"] },
    { "id": 37, "tasks": ["19.2", "19.3", "19.5", "19.6", "19.11", "19.12", "19.13", "19.14"] }
  ]
}
```
