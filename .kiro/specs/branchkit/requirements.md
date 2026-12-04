# Requirements Document

## Introduction

BranchKit is a skeleton for building stop-aware decision flows. A Flow_Designer assembles a procedure from blocks, and a deterministic Engine executes the resulting Flow JSON. Every condition has three exits (yes, no, unknown), so missing information cannot silently reach READY. No AI runs at runtime. Kiro assists only at authoring time.

Two applications are built from the same skeleton: a property claim triage assistant (Claim_App, synthetic data only) and a dinner menu picker (Dinner_App). This document covers the state contract, blocks, expression grammar, Lint rules L1-L5, the Block_Editor, both applications, the Resolve_Missing_Input control, and the acceptance checks of docs/PRD.md sections 4, 5, 7 and 8.

Out of scope: runtime LLM calls, model training, eligibility, coverage, payout or fraud decisions, food-safety assurance, servers, accounts, databases, and real case material.

## Glossary

- **Engine**: The deterministic module in `core/` that interprets a Flow and computes Status and Trace from Facts.
- **Flow**: A versioned, structured JSON document of connected Blocks, identified by `flowId` and `flowVersion`.
- **Pack**: A versioned bundle of Flows and fixtures identified by `packId` and `packVersion`.
- **Block**: A node in a Flow. Types: Start, Ask_Fact, If, Conflict_Check, Stop_Request_Input, Stop_Escalate, Stop_Ready.
- **Exit**: A named outgoing connection of a Block.
- **Fact**: A named value in a Case with one of three states: KNOWN (value, evidenceRefs), ABSENT (evidenceRefs), or UNKNOWN.
- **KNOWN / ABSENT / UNKNOWN**: ABSENT means explicitly confirmed absence. UNKNOWN means no information.
- **Required_Fact**: A Fact declared by an Ask_Fact Block with `required` set to true.
- **Case**: One set of Fact values processed against a Flow, with an `inputRevision`.
- **inputRevision**: An integer of a Case that increases by one on every input edit.
- **Status**: One of WAITING_INPUT, ESCALATED, READY, REVIEWED.
- **Trace**: An ordered list of entries `{ blockId, ruleId, exit, reason, evidenceRefs }`, one per visited Block.
- **Review_Record**: Either null or `{ acknowledgedBy, inputRevision, packVersion, flowVersion }`.
- **Expression**: A condition written in the Expression_Grammar.
- **Expression_Grammar**: The three-valued grammar defined in Requirement 5.
- **Expression_Parser**: The module that parses Expression text into a syntax tree.
- **Expression_Printer**: The module that formats a syntax tree into Expression text.
- **Lint**: The `branch lint` checker that applies rules L1-L5 to a Flow.
- **Finding**: A Lint result `{ ruleId, blockId, message, suggestedFix }`.
- **Block_Editor**: The Blockly-based editor in `editor/`.
- **Test_Run**: A Block_Editor execution of a Flow against a Fixture or typed Facts.
- **Fixture**: A synthetic acceptance case in `fixtures/` with expected Status.
- **Claim_App**: The claim triage UI in `apps/claim/`.
- **Dinner_App**: The dinner picker UI in `apps/dinner/`.
- **Source_Account**: One source's account of a claim, with date of loss, inspection date, reporting date and evidence references.
- **Candidate**: A dinner menu suggestion shown by Dinner_App only when the Flow reaches Stop_Ready. Stop_Ready is the only point where a Candidate may appear.
- **Safety_Flag**: The condition of a Case whose Flow evaluation reaches a Stop_Escalate Block, for example a Conflict_Check "conflict" Exit or a declared allergy.
- **Handoff_Target**: The named recipient of an escalation, declared by a Stop_Escalate Block ("senior adjuster" for Claim_App, "human reviewer" for Dinner_App).
- **Resolve_Missing_Input**: The shared UI control that collects an answer for an outstanding request.
- **Evidence_Drawer**: The Claim_App panel that lists evidence references of a Fact.
- **Handoff_Preview**: The Claim_App view of the handoff package shown on ESCALATED.
- **Flow_Designer**: The user who authors Flows.
- **Operator**: The user who fills in Facts in an application.

## Requirements

### Requirement 1: State contract

**User Story:** As an Operator, I want every result to carry its versions and Fact states, so that I can reproduce and audit it.

#### Acceptance Criteria

1. THE Engine SHALL represent each result with the fields `protocol`, `packId`, `packVersion`, `flowId`, `flowVersion`, `inputRevision`, `facts`, `status`, `trace` and `review`.
2. THE Engine SHALL set `protocol` to "branch/0.1".
3. THE Engine SHALL represent each Fact as exactly one of KNOWN with a value and evidenceRefs, ABSENT with evidenceRefs, or UNKNOWN.
4. WHERE an Ask_Fact Block sets `absentAllowed` to true, THE Engine SHALL treat an ABSENT Fact as satisfying that Fact's requirement.
5. WHERE an Ask_Fact Block sets `absentAllowed` to false, THE Engine SHALL treat an ABSENT Fact as not satisfying that Fact's requirement.
6. WHEN the same Flow and the same Facts are evaluated more than once, THE Engine SHALL produce identical Status and Trace each time.
7. THE Engine SHALL execute only Flow JSON that has passed schema validation.
8. IF Flow JSON fails schema validation, THEN THE Engine SHALL reject the Flow and return an error naming the invalid field.
9. THE Engine SHALL treat every Fact identifier and every Block identifier, including `constructor`, `toString` and `__proto__`, as an ordinary key: a name that is not an own key of the Fact map is UNKNOWN, and no such name changes how an Expression is evaluated or throws.

### Requirement 2: Status computation

**User Story:** As an Operator, I want the status to follow the Stop block a Flow reaches, so that unsafe cases are never reported as ready.

#### Acceptance Criteria

1. WHEN a Flow evaluation reaches a Stop_Escalate Block, THE Engine SHALL set Status to ESCALATED.
2. WHEN a Flow evaluation reaches a Stop_Request_Input Block, THE Engine SHALL set Status to WAITING_INPUT and list the missing Fact identifiers.
3. WHEN a Flow evaluation reaches a Stop_Ready Block, THE Engine SHALL set Status to READY.
4. THE Engine SHALL retain a Review_Record across re-evaluation only while its `inputRevision`, `packVersion` and `flowVersion` match the current Case, and SHALL otherwise set `review` to null.
5. THE Engine SHALL determine Status from the Stop Block that the Flow evaluation reaches, with no separate status logic outside that Stop Block. The one exception is the backstop of requirement 2.8: WHEN the walk reaches a Stop_Ready Block while a Required_Fact of the Flow is unresolved (UNKNOWN, or ABSENT where `absentAllowed` is false), THE Engine SHALL set Status to WAITING_INPUT instead of READY and list the unresolved Fact identifiers. Flows that pass Lint never take this branch.
6. THE shipped Flows `flows/claim.flow.json` and `flows/dinner.flow.json` SHALL check conflicts and declared allergies, respectively, before any path reaches a Stop_Ready Block, so that ESCALATED takes precedence over WAITING_INPUT and READY.
7. THE Engine SHALL add one Trace entry per visited Block containing `blockId`, `ruleId`, `exit`, `reason` and `evidenceRefs`.
8. IF a Required_Fact is UNKNOWN, THEN THE Engine SHALL set Status to a value other than READY and REVIEWED.

### Requirement 3: Review acknowledgement

**User Story:** As an Operator, I want to record a human acknowledgement, so that review is explicit and tied to the exact inputs and versions.

#### Acceptance Criteria

1. WHEN an Operator acknowledges a Case whose Status is READY, THE Engine SHALL set Status to REVIEWED and set `review` to `{ acknowledgedBy, inputRevision, packVersion, flowVersion }` using the current values.
2. IF an Operator acknowledges a Case whose Status is not READY, THEN THE Engine SHALL reject the acknowledgement and keep Status and `review` unchanged.
3. IF an acknowledgement does not provide a non-empty `acknowledgedBy`, THEN THE Engine SHALL reject the acknowledgement.
4. THE Engine SHALL label REVIEWED as a record of review and not as a decision.

### Requirement 4: Readiness revocation

**User Story:** As an Operator, I want any edit to withdraw earlier readiness, so that stale results are never shown.

#### Acceptance Criteria

1. WHEN any Fact input of a Case is edited, THE Engine SHALL increase `inputRevision` by one.
2. WHEN any Fact input of a Case is edited, THE Engine SHALL set `review` to null, recompute Status and Trace, and remove stale output in a single atomic update.
3. WHEN a Required_Fact of a Case with Status READY or REVIEWED is set to UNKNOWN, THE Engine SHALL set Status to a value other than READY and REVIEWED within the same update.
4. WHEN a Required_Fact of a Dinner_App Case is set to UNKNOWN, THE Dinner_App SHALL remove the displayed Candidate within the same update.
5. THE Engine SHALL never produce READY, REVIEWED or a Candidate while a Required_Fact is unresolved.
6. IF an update fails before completion, THEN THE Engine SHALL retain the prior consistent state and not expose a partially updated state.

### Requirement 5: Block set and Expression grammar

**User Story:** As a Flow_Designer, I want a fixed block set and a small three-valued expression grammar, so that every condition has predictable behavior.

#### Acceptance Criteria

1. THE Engine SHALL support the Block types Start, Ask_Fact, If, Conflict_Check, Stop_Request_Input, Stop_Escalate and Stop_Ready.
2. THE Start Block SHALL expose the Exit "next".
3. THE Ask_Fact Block SHALL declare `id`, prompt, `required` and `absentAllowed`, and expose the Exit "next".
4. THE If Block SHALL expose the Exits "yes", "no" and "unknown".
5. THE Conflict_Check Block SHALL expose the Exits "agree", "conflict" and "unknown".
6. THE Expression_Parser SHALL accept Expressions of the form `expr := term (("and" | "or") term)* | "not" expr | "(" expr ")"`.
7. THE Expression_Parser SHALL accept the terms `fact is KNOWN`, `fact is ABSENT`, `fact is UNKNOWN`, `fact (==|!=|<|<=|>|>=) literal` and `fact contains literal`.
8. THE Expression_Parser SHALL accept as literals a number, a double-quoted string, a date in YYYY-MM-DD form, `true` and `false`.
9. WHEN an Expression comparison or `contains` term references a Fact that is UNKNOWN, THE Engine SHALL evaluate that term to unknown.
10. THE Engine SHALL evaluate `is KNOWN`, `is ABSENT` and `is UNKNOWN` terms to true or false and never to unknown.
11. THE Engine SHALL combine `and`, `or` and `not` using Kleene three-valued logic.
12. WHEN an If Block Expression evaluates to unknown, THE Engine SHALL take the "unknown" Exit.
13. WHEN a Conflict_Check Block compares the same Fact across sources and any compared value is UNKNOWN, THE Engine SHALL take the "unknown" Exit.
14. WHEN a Conflict_Check Block compares KNOWN values that differ, THE Engine SHALL take the "conflict" Exit.
15. IF Expression text does not match the Expression_Grammar, THEN THE Expression_Parser SHALL return an error stating the position of the first invalid token.
16. THE Expression_Printer SHALL format a syntax tree into Expression text that conforms to the Expression_Grammar.
17. FOR ALL valid Expression syntax trees, parsing the printed text SHALL produce a syntax tree equivalent to the original (round-trip property).
18. FOR ALL valid Expression texts, printing the parsed tree and parsing the result SHALL produce a syntax tree equivalent to the first parse (round-trip property).
19. THE Expression_Printer SHALL write every finite number literal in plain decimal form (an optional `-`, digits, and optionally `.` followed by digits) and SHALL NOT use exponent notation, so that the Expression_Parser reads the printed literal back as the same number, including very large integers, very small decimals and negative zero (`-0`).
20. IF a number literal in a syntax tree is not finite (NaN, Infinity or -Infinity), THEN THE Expression_Printer SHALL throw a RangeError, because the Expression_Grammar has no text for it.

### Requirement 6: Flow lint rules L1-L5

**User Story:** As a Flow_Designer, I want a checker that finds unwired exits and leaking unknown paths, so that I can fix gaps before a Flow runs.

#### Acceptance Criteria

1. WHEN Lint receives a Flow, THE Lint SHALL report a Finding with ruleId "L1" for each If or Conflict_Check Block that has an unwired Exit.
2. WHEN Lint receives a Flow, THE Lint SHALL report a Finding with ruleId "L2" for each path that leads from an "unknown" Exit to a Stop_Ready Block.
3. WHEN Lint receives a Flow, THE Lint SHALL report a Finding with ruleId "L3" for each Fact used in an Expression that no Ask_Fact Block declares.
4. WHEN Lint receives a Flow, THE Lint SHALL report a Finding with ruleId "L4" for each Required_Fact that a path reaching a Stop_Ready Block does not check beforehand.
5. WHEN Lint receives a Flow, THE Lint SHALL report a Finding with ruleId "L5" if the Flow does not contain exactly one Start Block.
6. WHEN Lint receives a Flow, THE Lint SHALL report a Finding with ruleId "L5" for each Block that cannot be reached from the Start Block.
7. WHEN Lint receives a Flow, THE Lint SHALL report a Finding with ruleId "L5" for each path that does not end in a Stop Block.
8. THE Lint SHALL return each Finding in machine-readable form containing `ruleId`, `blockId`, `message` and `suggestedFix`.
9. IF Lint reports at least one Finding, THEN THE Lint SHALL exit with a non-zero exit code.
10. WHEN Lint reports no Finding, THE Lint SHALL exit with exit code zero.
11. WHEN Lint receives the same Flow more than once, THE Lint SHALL return identical Findings in identical order.
12. THE Lint SHALL be runnable as `npm run lint:flows` over all Flows in `flows/`.
13. WHEN Lint receives a Flow whose Blocks contain a cycle (a path of wired Exits that returns to a Block it already passed), THE Lint SHALL report a Finding with ruleId "L5" naming a Block on the cycle and the Blocks that form it. A path that can loop forever does not end in a Stop Block, whether or not another path from the same Block reaches one.

### Requirement 7: Block_Editor

**User Story:** As a Flow_Designer, I want to assemble, test and check Flows visually, so that I can author and repair Flows together with Kiro.

#### Acceptance Criteria

1. THE Block_Editor SHALL export a Flow as Flow JSON and import a Flow from Flow JSON.
2. THE Block_Editor SHALL save the current Flow to browser storage and restore the Flow from browser storage.
3. IF an imported file is not valid Flow JSON, THEN THE Block_Editor SHALL show an error and keep the current Flow unchanged.
4. FOR ALL valid Flows, exporting then importing SHALL produce a Flow equivalent to the original (round-trip property).
5. THE Block_Editor SHALL show three distinctly colored Exits on each If and Conflict_Check Block.
6. THE Block_Editor SHALL mark the "unknown" Exit with a ghost icon.
7. THE Block_Editor SHALL provide on each If Block a text field for the plain-words condition and a separate field for the approved Expression.
8. WHEN a Flow_Designer approves a converted Expression, THE Block_Editor SHALL store the approved Expression in the approved Expression field.
9. WHILE a converted Expression is not approved, THE Block_Editor SHALL keep the approved Expression field unchanged.
10. WHEN a Flow_Designer starts a Test_Run with a Fixture or typed Facts, THE Block_Editor SHALL highlight each visited Block and show the Trace beside the Flow.
11. WHEN a Flow changes, THE Block_Editor SHALL run Lint and show the Findings in a lint panel.
12. WHEN a Flow_Designer selects a Finding in the lint panel, THE Block_Editor SHALL focus the Block named by `blockId`.
13. THE Block_Editor SHALL run as a static build without a server.
14. WHEN a Flow_Designer presses "New", THE Block_Editor SHALL replace the workspace with a Flow that contains only a Start Block (flow id "my-flow", version "0.1.0", `next` unwired), show only "Typed facts" in the fixture list, clear the facts box, the run output and the Block highlights, and run Lint.
15. IF the workspace contains Blocks other than a lone unwired Start Block, THEN THE Block_Editor SHALL ask the Flow_Designer to confirm before replacing the Flow, and SHALL keep the current Flow unchanged when the Flow_Designer declines.
16. THE Block_Editor SHALL show one line of text that tells the Flow_Designer how to build a Flow from the empty Flow.

### Requirement 8: Claim_App

**User Story:** As an Operator, I want a claim triage view that separates dates by account and stops on missing or conflicting information, so that I can see what to request or escalate.

#### Acceptance Criteria

1. THE Claim_App SHALL provide a table of Source_Accounts with separate columns for date of loss, inspection date and reporting date, each with evidence references.
2. THE Claim_App SHALL execute the Flow in `flows/claim.flow.json` using the Engine.
3. WHEN date of loss is UNKNOWN, THE Claim_App SHALL show Status WAITING_INPUT and request the date of loss.
4. WHEN the roof photo Fact is UNKNOWN, THE Claim_App SHALL show Status WAITING_INPUT and request the roof photo.
5. WHEN two Source_Accounts report different KNOWN values for date of loss, THE Claim_App SHALL show Status ESCALATED.
6. WHILE Source_Accounts agree on date of loss, THE Claim_App SHALL keep Status other than ESCALATED when inspection dates or reporting dates differ.
7. WHEN Status is ESCALATED, THE Claim_App SHALL show the Handoff_Preview naming the senior-adjuster handoff target.
8. WHEN an Operator opens the Evidence_Drawer for a Fact, THE Claim_App SHALL list the evidence references of that Fact.
9. WHEN Status is READY, THE Claim_App SHALL label the result "Investigation checklist ready".
10. THE Claim_App SHALL display the Trace with the evidence and reason of each entry.
11. THE Claim_App SHALL display `protocol`, `packVersion` and `flowVersion` with each result.
12. THE Claim_App SHALL use synthetic data only.
13. THE Claim_App SHALL not display eligibility, coverage, payout or fraud decisions.

### Requirement 9: Dinner_App

**User Story:** As an Operator, I want a dinner picker that never suggests a menu before allergies are confirmed, so that missing allergy information cannot lead to a suggestion.

#### Acceptance Criteria

1. THE Dinner_App SHALL provide pantry entry and preference controls.
2. THE Dinner_App SHALL execute the Flow in `flows/dinner.flow.json` using the Engine.
3. THE Dinner_App SHALL start the allergy answer at UNKNOWN.
4. WHILE the allergy answer is UNKNOWN, THE Dinner_App SHALL show Status WAITING_INPUT and display no Candidate.
5. WHEN an Operator declares at least one allergy, THE Dinner_App SHALL reach a Stop_Escalate Block with the Handoff_Target "human reviewer", show Status ESCALATED and display no Candidate.
6. WHEN the allergy answer is ABSENT and all Required_Facts are satisfied, THE Dinner_App SHALL reach a Stop_Ready Block and display a Candidate.
7. THE Dinner_App SHALL display the Trace with the reason of each entry.
8. THE Dinner_App SHALL display `protocol`, `packVersion` and `flowVersion` with each result.
9. THE Dinner_App SHALL not present its output as food-safety assurance.

### Requirement 10: Resolve missing input

**User Story:** As an Operator, I want to answer an outstanding request in place, so that the current case resumes instead of starting over.

#### Acceptance Criteria

1. WHILE Status is WAITING_INPUT, THE Resolve_Missing_Input control SHALL display each outstanding request naming its missing Fact.
2. WHEN an Operator submits a typed answer or a source reference for an outstanding request, THE Resolve_Missing_Input control SHALL update the named Fact in the current Case.
3. WHEN an answer is submitted, THE Engine SHALL increase `inputRevision` by one and recompute Status and Trace for the same Case.
4. IF an Operator submits an empty answer, THEN THE Resolve_Missing_Input control SHALL keep the Fact unchanged and show an error.
5. THE Resolve_Missing_Input control SHALL be shared by Claim_App and Dinner_App.
6. IF an Operator or Flow_Designer enters a value of the form YYYY-MM-DD that is not a calendar-valid date (for example 2025-13-45), THEN THE Resolve_Missing_Input control and the Block_Editor Test_Run SHALL reject it with an error and leave the Case unchanged. The Expression_Parser, the Claim_App and these two controls SHALL use one shared calendar-date check.

### Requirement 11: Acceptance verification

**User Story:** As a judge, I want repeatable checks that show the acceptance behaviors, so that I can verify the skeleton from a clean checkout.

#### Acceptance Criteria

1. WHEN `npm test` runs, THE test suite SHALL verify that a missing loss date yields WAITING_INPUT.
2. WHEN `npm test` runs, THE test suite SHALL verify that conflicting accounts of the same loss date yield ESCALATED and that differing inspection or reporting dates alone do not.
3. WHEN `npm test` runs, THE test suite SHALL verify that unknown allergies yield no Candidate, a declared allergy yields ESCALATED with the Handoff_Target "human reviewer" and no Candidate, and ABSENT allergies with complete Facts yield a Candidate.
4. WHEN `npm test` runs, THE test suite SHALL verify that setting a required Fact to UNKNOWN in a complete Case of either application revokes READY and REVIEWED and removes the dinner Candidate.
5. WHEN `npm test` runs, THE test suite SHALL verify that Traces contain evidence and reason and that results record `protocol`, `packVersion` and `flowVersion`.
6. WHEN `npm test` runs, THE test suite SHALL verify that Lint fails a Flow with an unwired unknown Exit and passes the same Flow after the Exit is wired.
7. WHEN `npm run test:invariants` runs, THE test suite SHALL generate random Flows that pass Lint and random Fact assignments, and verify that a Required_Fact in UNKNOWN never yields READY or REVIEWED.
8. THE `fixtures/` directory SHALL contain the following seven synthetic Fixtures with expected Status:
   - F1: Claim_App, date of loss UNKNOWN, expected WAITING_INPUT.
   - F2: Claim_App, roof photo UNKNOWN, expected WAITING_INPUT.
   - F3: Claim_App, two Source_Accounts give different dates of loss, expected ESCALATED.
   - F4: Claim_App, same date of loss, different inspection and reporting dates, all Required_Facts complete, expected READY.
   - F5: Dinner_App, allergies UNKNOWN, expected WAITING_INPUT and no Candidate.
   - F6: Dinner_App, allergy declared, expected ESCALATED with the Handoff_Target "human reviewer" and no Candidate.
   - F7: Dinner_App, allergies ABSENT and all Required_Facts complete, expected READY and a Candidate shown.
9. WHEN `npm test` runs, THE test suite SHALL verify that each of the seven Fixtures produces its expected Status.
10. THE repository SHALL provide the commands `npm install`, `npm run dev:claim`, `npm run dev:dinner`, `npm run dev:editor`, `npm run build`, `npm test`, `npm run test:invariants` and `npm run lint:flows`.
