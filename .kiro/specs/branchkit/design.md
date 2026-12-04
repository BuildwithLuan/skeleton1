# Design Document

## Overview

BranchKit is split into a deterministic, AI-free runtime (`core/`) and two authoring-time surfaces: a visual `editor/` and two thin `apps/` built on the same runtime. The runtime's only job is to interpret a validated Flow against a Case's Facts and produce a State Contract result (status, trace, review) with no hidden state and no network or model calls. Everything that varies behavior at runtime is data: Flow JSON, Fact values, and the fixed Expression Grammar.

The central correctness guarantee threading through the whole design is the **readiness-revocation invariant**: an unresolved Required_Fact (UNKNOWN, or ABSENT where not allowed) can never produce READY, REVIEWED, or a dinner Candidate, no matter what Flow, what Case history, or what sequence of edits produced the current state. Every other design decision — Kleene three-valued expression evaluation, the unknown exit on `If`/`Conflict_Check`, the lint rules L1-L5, and the atomic recompute-on-edit rule — exists to make that invariant hold structurally rather than by convention.

Kiro's role is confined to authoring time: proposing blocks that close lint gaps, and converting plain-words conditions to the Expression Grammar for designer approval. None of that logic lives in `core/`; the runtime never calls out to a model.

## Architecture

```mermaid
flowchart TB
    subgraph Authoring["Authoring time (Kiro-assisted)"]
        Editor["editor/ (Blockly-based Block_Editor)"]
        FlowJSON["flows/*.flow.json"]
        Editor -- export/import --> FlowJSON
    end

    subgraph Runtime["Runtime (no AI, static build)"]
        Schema["Flow schema validator"]
        Parser["Expression_Parser / Printer"]
        Engine["Engine (core/engine)"]
        Lint["Lint (core/lint, L1-L5)"]
        Claim["apps/claim"]
        Dinner["apps/dinner"]
        RMI["Resolve_Missing_Input (shared control)"]
    end

    FlowJSON --> Schema --> Engine
    FlowJSON --> Lint
    Editor -- Test_Run --> Engine
    Editor -- Finding display --> Lint
    Engine -- Expression text --> Parser
    Claim --> Engine
    Dinner --> Engine
    Claim --> RMI
    Dinner --> RMI
    RMI --> Engine
```

**Layering rule:** `core/` has no dependency on `editor/` or `apps/`. `editor/` and `apps/` depend only on `core/`'s public interface. This lets the same Engine, Parser, and Lint run inside the editor's Test_Run, inside each app, and inside the Node-based test suite without divergence — a structural precondition for Requirement 1.6 (determinism) and 6.11 (lint determinism).

### Module layout

```text
core/
  schema/        Flow JSON Schema + validator, error-with-field-path reporting
  expr/          Expression_Parser, Expression_Printer, Kleene evaluator, AST types
  engine/        Flow interpreter: block visitor, status computation, trace builder,
                 review/acknowledgement handling, edit/recompute (readiness revocation)
  lint/          L1-L5 checkers, Finding type, CLI entry (bin for lint:flows)
  model/         Shared types: Block, Flow, Fact, Case, Status, Trace, Finding, Review
editor/
  blocks/        Blockly block definitions (Start, Ask_Fact, If, Conflict_Check,
                 Stop_Request_Input, Stop_Escalate, Stop_Ready) with three colored
                 exits + ghost unknown icon on If and Conflict_Check
  testrun/       Test_Run harness: runs core/engine against a Fixture or typed facts,
                 maps trace entries back to block ids for highlighting
  lintpanel/     Renders core/lint Findings, click-to-focus on blockId
  storage/       Export/import to Flow JSON file; save/restore to browser storage
apps/
  claim/         Claim_App: source-account table, evidence drawer, handoff preview,
                 uses flows/claim.flow.json
  dinner/        Dinner_App: pantry/preference controls, candidate display,
                 uses flows/dinner.flow.json
  shared/        Resolve_Missing_Input control, trace/version display, used by both apps
flows/
  claim.flow.json
  dinner.flow.json
fixtures/
  claim/*.json, dinner/*.json   the seven synthetic Fixtures F1-F7 (PRD section 8,
                                 item 8) with expected Status; any extra fixtures are optional
tests/
  unit/          example-based tests (block shape, UI wiring, labels)
  property/      fast-check property tests, one file per design Property
  invariants/    the cross-cutting random-flow/random-fact invariant test (Req 11.7)
```

Vite builds `editor/`, `apps/claim/`, and `apps/dinner/` as independent static entry points sharing `core/` and `apps/shared/`. There is no server; `core/lint`'s CLI entry is the only Node-targeted executable (`npm run lint:flows`).

## Components and Interfaces

### 1. Flow schema validator (`core/schema`)

- `validateFlow(json: unknown): Result<Flow, SchemaError>` where `SchemaError` names the first invalid field path.
- The Engine and the Block_Editor's import both call this before accepting a Flow. Lint operates on already-schema-valid Flow objects (a Flow that fails schema validation is a schema error, not a lint Finding).

### 2. Expression_Parser / Expression_Printer (`core/expr`)

- `parse(text: string): Result<Expr, ParseError>` — `ParseError` carries the character position of the first invalid token.
- `print(expr: Expr): string` — total function over the `Expr` AST whose number literals are finite; always produces grammar-conforming text. Numbers are written as plain decimal text with no exponent form (the grammar has none): the shortest round-trip digits of `String(n)` are expanded in place, and `-0` prints as `-0`. A non-finite number literal (NaN, Infinity) has no grammar text, so `print` throws `RangeError` for it instead of emitting text that `parse` would reject.
- `evaluate(expr: Expr, facts: FactMap): Trit` where `Trit = 'true' | 'false' | 'unknown'`.
- `FactMap` is a prototype-less object (`Object.create(null)`) inside the Engine, and `evaluate` reads a fact only when `Object.hasOwn(facts, id)`; callers may pass a plain object. Identifiers such as `constructor` or `__proto__` are therefore ordinary keys (Requirement 1.9). `validateFlow` builds its `blocks` map the same way. `isIsoDate(text)` in `core/model` is the one calendar-date check shared by the parser, the apps and the editor (Requirement 10.6).
- The AST (`Expr`) mirrors the grammar directly: `And`, `Or`, `Not`, `IsState` (KNOWN/ABSENT/UNKNOWN), `Compare` (`==`,`!=`,`<`,`<=`,`>`,`>=`), `Contains`, each carrying a `factId` and, where relevant, a typed `Literal` (`number | string | date | boolean`).
- Kleene evaluation is implemented as a small truth-table module (`kleeneAnd`, `kleeneOr`, `kleeneNot`) independent of the AST walker, so the And/Or/Not combinators are provably table-driven rather than ad hoc — this is what the Property 12 truth-table test exercises directly.

### 3. Engine (`core/engine`)

- `run(flow: Flow, facts: FactMap, context: { packId, packVersion, inputRevision, review?: ReviewRecord | null }): EngineResult` — pure function, no I/O. `EngineResult` is the State Contract shape (Requirement 1.1). `run` never uses a Review_Record for routing. It only carries a supplied `review` forward when its `inputRevision`, `packVersion` and `flowVersion` equal the current Case's values, and otherwise returns `review = null` (Requirement 2.4). `run` itself never returns REVIEWED from a flow walk; a retained matching record is the only way a previously REVIEWED result stays REVIEWED.
- `acknowledge(result: EngineResult, acknowledgedBy: string): Result<EngineResult, AckError>` — the only producer of REVIEWED. It transitions READY → REVIEWED and records the current `{ acknowledgedBy, inputRevision, packVersion, flowVersion }`; it rejects otherwise without mutating status or review (Requirement 3).
- `applyEdit(result: EngineResult, factId: FactId, newValue: FactValue): EngineResult` — the single atomic entry point for any Fact change. Internally: increments `inputRevision`, re-runs `run` against the updated facts, and returns a wholly new `EngineResult`. Because `inputRevision` changed, the old review record can never match, so `review` is always null after an edit (Requirements 4.1, 4.2). There is no partial-update path; callers (apps, Resolve_Missing_Input) never mutate `facts`/`status`/`trace` directly, which is what makes Requirement 4.2's atomicity structural rather than a discipline the caller must uphold.
- Internally the block visitor is a straightforward graph walk from the single Start block, evaluating `If`/`Conflict_Check` via `core/expr`, and resolving requirement-satisfaction for each Ask_Fact via its Required_Fact `(state, absentAllowed)` pair.
- Status is set by the Stop block the walk reaches (Requirement 2.5), with one exception: a Stop_Ready reached while a Required_Fact of the Flow is unresolved yields WAITING_INPUT with the unresolved Fact identifiers (the fail-closed backstop in `core/engine/run.js`, Requirement 2.8; Flows that pass Lint never take it): Stop_Escalate → ESCALATED (this is what "safety flag" means: a path that reached a Stop_Escalate, e.g. a Conflict_Check "conflict" exit or a declared allergy), Stop_Request_Input → WAITING_INPUT with its missing Fact identifiers, Stop_Ready → READY. The engine has no separate precedence function. Precedence of ESCALATED over WAITING_INPUT over READY comes from flow structure: the shipped `claim.flow.json` and `dinner.flow.json` check conflicts and declared allergies before any path can reach Stop_Ready (Requirement 2.6), and L2/L4 lint guarantee unknown or unchecked Required_Facts cannot reach Stop_Ready. Property 5 pins this down.

### 4. Lint (`core/lint`)

- `lint(flow: Flow): Finding[]`, deterministic and order-stable for a given Flow (Requirement 6.11) — achieved by walking blocks in a fixed traversal order (declaration order from Start) rather than any unordered structure (e.g. Set/Map iteration) that could vary.
- Each rule (L1-L5) is an independently testable sub-checker returning `Finding[]`; `lint` concatenates them in rule order (L1, L2, L3, L4, L5).
- CLI wrapper (`bin/lint-flows.js`) calls `lint` over every file in `flows/`, prints machine-readable Findings, and sets `process.exitCode` to 0 only when the combined Finding list is empty across all Flows.

### 5. Block_Editor (`editor/`)

- Built on Google Blockly; each block type registers its exits as Blockly outputs with fixed colors (yes=green-ish, no=red-ish, unknown=grey + ghost icon glyph), matching the three-exit requirement structurally — a block literally cannot be assembled with fewer than three exits.
- `If` blocks carry two text fields: `conditionText` (plain words, free text) and `approvedExpression` (grammar text, write-only through an explicit "approve" action that calls `core/expr.parse` to validate before committing).
- Test_Run calls `core/engine.run` with the current in-memory Flow (converted via the same export path used for file export, so Test_Run always exercises genuinely valid Flow JSON) and a chosen Fixture or typed facts, then highlights every `blockId` present in the returned trace.
- The lint panel re-runs `core/lint.lint` on every Flow mutation and lists Findings; selecting one scrolls/focuses the named block.
- Export/import and save/restore to browser storage both serialize through the same Flow JSON representation validated by `core/schema`, so both are round-trip channels over the identical format.

### 6. apps/claim and apps/dinner

- Both apps are thin: a Case store (Facts + inputRevision), a render of the latest `EngineResult`, and calls into `core/engine` for every state change. Neither app contains flow-interpretation or status-precedence logic — that would duplicate the Engine and risk drift from the determinism guarantee.
- `apps/claim` additionally renders the Source_Account table (one row per account, columns for date of loss / inspection date / reporting date, each with its own evidenceRefs) and derives Conflict_Check inputs from that table; the Handoff_Preview is a template keyed off the Stop_Escalate block's named target in the trace.
- `apps/dinner` additionally renders pantry/preference controls, with the allergy answer starting at UNKNOWN. A declared allergy routes the Flow to a Stop_Escalate Block with Handoff_Target "human reviewer" (ESCALATED) and never a Candidate. A Candidate is displayed only when the Trace ends at Stop_Ready, derived purely from `EngineResult.status` and the Trace, never from re-deriving allergy logic client-side. The UI does not present output as food-safety assurance (Requirement 9.9).

### 7. Resolve_Missing_Input (`apps/shared`)

- `listOutstanding(result: EngineResult): MissingRequest[]` reads the missing-fact list the Engine attached at `Stop_Request_Input` (Requirement 2.2).
- `submit(result, factId, value)` validates the answer is non-empty, then delegates to `core/engine.applyEdit`; an empty/whitespace-only submission is rejected before reaching the Engine and leaves the Case untouched.
- Shared verbatim between both apps (same module, not a per-app reimplementation), satisfying Requirement 10.5 by construction.

## Data Models

```text
Flow {
  flowId: string
  flowVersion: string
  start: BlockId
  blocks: Record<BlockId, Block>
}

Block =
  | { type: "Start", exits: { next: BlockId } }
  | { type: "Ask_Fact", id: FactId, prompt: string, required: boolean,
      absentAllowed: boolean, exits: { next: BlockId } }
  | { type: "If", expression: string, conditionText?: string,
      exits: { yes: BlockId, no: BlockId, unknown: BlockId } }
  | { type: "Conflict_Check", factId: FactId, sources: string[],
      exits: { agree: BlockId, conflict: BlockId, unknown: BlockId } }
  | { type: "Stop_Request_Input", missing: FactId[] }
  | { type: "Stop_Escalate", handoffTarget: string }
  | { type: "Stop_Ready" }

// `conditionText` is an optional, editor-only field of If blocks (Requirements 7.4 and 7.7). The Engine and Lint never read it,
// schema validation accepts it, and export then import keeps it. The editor's "approved expression" field is `expression`.

Fact =
  | { tag: "KNOWN", value: Literal, evidenceRefs: string[] }
  | { tag: "ABSENT", evidenceRefs: string[] }
  | { tag: "UNKNOWN" }

Case {
  facts: Record<FactId, Fact>
  inputRevision: number
}

EngineResult {            // the State Contract
  protocol: "branch/0.1"
  packId: string
  packVersion: string
  flowId: string
  flowVersion: string
  inputRevision: number
  facts: Record<FactId, Fact>
  status: "WAITING_INPUT" | "ESCALATED" | "READY" | "REVIEWED"
  trace: TraceEntry[]
  review: null | { acknowledgedBy: string, inputRevision: number,
                   packVersion: string, flowVersion: string }
}

TraceEntry { blockId: BlockId, ruleId: string | null, exit: string,
             reason: string, evidenceRefs: string[] }

Finding { ruleId: "L1"|"L2"|"L3"|"L4"|"L5", blockId: BlockId,
          message: string, suggestedFix: string }

Expr =
  | { kind: "And" | "Or", left: Expr, right: Expr }
  | { kind: "Not", inner: Expr }
  | { kind: "IsState", factId: FactId, state: "KNOWN"|"ABSENT"|"UNKNOWN" }
  | { kind: "Compare", factId: FactId, op: "=="|"!="|"<"|"<="|">"|">=", literal: Literal }
  | { kind: "Contains", factId: FactId, literal: Literal }

Literal = { kind: "number", value: number } | { kind: "string", value: string }
        | { kind: "date", value: string /* YYYY-MM-DD */ } | { kind: "boolean", value: boolean }

Fixture { name: string, case: Case, flowId: FlowId, expectedStatus: Status }
```

Design decisions:
- `Fact` is a tagged union, not an object with optional fields, so "exactly one of KNOWN/ABSENT/UNKNOWN" (Requirement 1.3) is enforced by the type itself rather than by a validation pass.
- `EngineResult` is always produced wholesale by `run`/`applyEdit`, never patched in place, which is what makes the atomic-update requirement (4.2, 4.6) a consequence of the function being pure and total rather than a separate transactional mechanism to build.
- `Expr` deliberately has no "unknown" literal node — `unknown` only ever arises from *evaluating* a `Compare`/`Contains` term against an `UNKNOWN` fact (Requirement 5.9), never from parsing; this keeps the parser total over its grammar and keeps "can this expression even be unknown" a property of evaluation, not syntax.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Result shape and fact tagging

For any schema-valid Flow and any Case, running the Engine produces a result containing `protocol` ("branch/0.1"), `packId`, `packVersion`, `flowId`, `flowVersion`, `inputRevision`, `facts`, `status`, `trace`, and `review`, and every Fact in `facts` is represented as exactly one of KNOWN(value, evidenceRefs), ABSENT(evidenceRefs), or UNKNOWN.

**Validates: Requirements 1.1, 1.2, 1.3**

### Property 2: Schema gate on execution

For any JSON value, if it fails Flow schema validation the Engine SHALL reject it with an error naming the first invalid field and SHALL NOT execute it; for any JSON value that passes schema validation, the Engine SHALL execute it.

**Validates: Requirements 1.7, 1.8**

### Property 3: Determinism

For any Flow and any Case, evaluating the same Flow against the same Facts more than once SHALL produce Status and Trace values that are identical on every evaluation.

**Validates: Requirements 1.6**

### Property 4: Required-fact satisfaction depends on absentAllowed

For any Ask_Fact Block and an ABSENT Fact for that Block's id, the Fact satisfies the Block's requirement if and only if `absentAllowed` is true.

**Validates: Requirements 1.4, 1.5**

### Property 5: Status is the reached Stop block

For any schema-valid Flow and any Case, the Engine SHALL set Status to ESCALATED if the walk reaches a Stop_Escalate Block, to WAITING_INPUT (listing the missing Fact identifiers) if it reaches a Stop_Request_Input Block, and to READY if it reaches a Stop_Ready Block, with no status logic outside the reached Stop Block except the backstop: a Stop_Ready reached while a Required_Fact is unresolved yields WAITING_INPUT, never READY. For the shipped `claim.flow.json` and `dinner.flow.json`, any Case with a conflicting date of loss or a declared allergy reaches Stop_Escalate before any Stop_Ready, so ESCALATED takes precedence over WAITING_INPUT and READY.

**Validates: Requirements 2.1, 2.2, 2.3, 2.5, 2.6, 2.8**

### Property 6: Trace completeness

For any Flow and any Case, the Trace SHALL contain exactly one entry per visited Block, and every entry SHALL contain `blockId`, `exit`, `reason`, and `evidenceRefs`.

**Validates: Requirements 2.7**

### Property 7: The central readiness-revocation invariant

For any Flow that passes Lint, any Case, and any sequence of Fact edits applied to that Case (including edits that set a Required_Fact to UNKNOWN), the Engine SHALL NOT report Status READY or REVIEWED, and the Dinner_App SHALL NOT display a Candidate, at any point while a Required_Fact for that Flow is UNKNOWN or is ABSENT where not allowed.

**Validates: Requirements 2.8, 4.3, 4.4, 4.5, 11.4, 11.7**

### Property 8: Edit atomicity

For any Case and any single Fact edit, applying the edit SHALL increase `inputRevision` by exactly one, set `review` to null, and replace Status and Trace with the values freshly computed from the updated Facts, all as a single result with no intermediate partially-updated state observable.

**Validates: Requirements 4.1, 4.2**

### Property 9: Acknowledgement gating

For any result and any `acknowledgedBy` string, acknowledging SHALL transition Status from READY to REVIEWED and set `review` to the current `{ acknowledgedBy, inputRevision, packVersion, flowVersion }` if and only if Status is READY and `acknowledgedBy` is non-empty; otherwise Status and `review` SHALL remain unchanged.

**Validates: Requirements 3.1, 3.2, 3.3**

### Property 10: Review record survival

For any REVIEWED result and any re-evaluation of the same Flow, the Review_Record SHALL be retained only while its `inputRevision`, `packVersion` and `flowVersion` all equal the current Case's values, and SHALL otherwise be null. For any Fact edit, `inputRevision` changes, so the Review_Record SHALL be null afterwards and Status SHALL be recomputed from the reached Stop Block. REVIEWED is only ever produced by acknowledging a READY result.

**Validates: Requirements 2.4, 3.1, 4.2**

### Property 11: UNKNOWN facts make comparison/contains terms unknown, never state-check terms

For any Expression and any Fact assignment, a `Compare` or `Contains` term referencing an UNKNOWN Fact SHALL evaluate to unknown, while an `is KNOWN` / `is ABSENT` / `is UNKNOWN` term SHALL always evaluate to true or false and never to unknown.

**Validates: Requirements 5.9, 5.10**

### Property 12: Kleene combinators match the three-valued truth table

For all pairs of trit values (true, false, unknown), `and`, `or`, and `not` as evaluated by the Engine SHALL match the standard Kleene three-valued truth table.

**Validates: Requirements 5.11**

### Property 13: If and Conflict_Check exit routing

For any If Block, the Engine SHALL take the "unknown" exit if and only if the Block's Expression evaluates to unknown. For any Conflict_Check Block comparing the same Fact across sources, the Engine SHALL take "unknown" if any compared value is UNKNOWN, "conflict" if all compared values are KNOWN and differ, and "agree" if all compared values are KNOWN and equal.

**Validates: Requirements 5.12, 5.13, 5.14**

### Property 14: Expression round-trip (tree-first)

For all valid Expression syntax trees, parsing the text produced by the Printer SHALL produce a syntax tree equivalent to the original.

**Validates: Requirements 5.17, 5.19**

### Property 15: Expression round-trip (text-first)

For all valid Expression texts, printing the parsed tree and parsing the result SHALL produce a syntax tree equivalent to the first parse.

**Validates: Requirements 5.18, 5.19**

### Property 16: Invalid expression text is rejected with position

For any Expression text that does not match the Expression Grammar, the Parser SHALL return an error identifying the character position of the first invalid token, and SHALL NOT return a syntax tree.

**Validates: Requirements 5.15**

### Property 17: Lint rule L1 — unwired exits

For any Flow, Lint SHALL report an L1 Finding naming `blockId` for each If or Conflict_Check Block that has at least one unwired exit, and SHALL report no L1 Finding for a Block with all exits wired.

**Validates: Requirements 6.1**

### Property 18: Lint rule L2 — leaking unknown paths

For any Flow, Lint SHALL report an L2 Finding for each path from an "unknown" exit that leads to a Stop_Ready Block, and SHALL report no L2 Finding when no such path exists.

**Validates: Requirements 6.2**

### Property 19: Lint rule L3 — undeclared facts

For any Flow, Lint SHALL report an L3 Finding for each Fact identifier referenced by an Expression that no Ask_Fact Block declares, and SHALL report no L3 Finding for a Fact that is declared.

**Validates: Requirements 6.3**

### Property 20: Lint rule L4 — unchecked required facts before Stop_Ready

For any Flow, Lint SHALL report an L4 Finding for each Required_Fact that some path reaching a Stop_Ready Block does not check beforehand, and SHALL report no L4 Finding when every such path checks every Required_Fact.

**Validates: Requirements 6.4**

### Property 21: Lint rule L5 — structural well-formedness

For any Flow, Lint SHALL report an L5 Finding if the Flow does not contain exactly one Start Block, for each Block unreachable from Start, and for each path that does not end in a Stop Block; Lint SHALL report no L5 Finding when the Flow has exactly one Start, every Block is reachable, and every path ends in a Stop Block. Lint SHALL also report an L5 Finding for each cycle of wired Exits, naming a Block on the cycle; a Flow without cycles (including one where two paths merge) gets no cycle Finding. The cycle search is an iterative depth-first search with white, grey and black marks (no recursion, O(blocks + exits)); each back edge yields one Finding, in traversal order from the root and then declaration order for unreachable Blocks.

**Validates: Requirements 6.5, 6.6, 6.7, 6.13**

### Property 22: Lint determinism and exit code correspondence

For any Flow, running Lint more than once SHALL produce identical Findings in identical order; Lint SHALL exit with a non-zero code if and only if at least one Finding was reported, and with exit code zero otherwise.

**Validates: Requirements 6.9, 6.10, 6.11**

### Property 23: Block_Editor export/import round-trip

For all valid Flows, exporting to Flow JSON and then importing SHALL produce a Flow equivalent to the original; for any payload that is not valid Flow JSON, import SHALL show an error and leave the current Flow unchanged.

**Validates: Requirements 7.1, 7.3, 7.4**

### Property 24: Browser-storage round-trip

For all valid Flows, saving to browser storage and then restoring SHALL produce a Flow equivalent to the original.

**Validates: Requirements 7.2**

### Property 25: Expression approval gating

For any If Block and any candidate converted Expression, the approved Expression field SHALL be updated to that value if and only if the Flow_Designer approves it; while unapproved, the approved Expression field SHALL remain unchanged regardless of edits to the plain-words condition text.

**Validates: Requirements 7.8, 7.9**

### Property 26: Test_Run highlighting matches trace

For any Flow and any Fixture or typed Facts, the set of Blocks highlighted by a Test_Run SHALL equal exactly the set of `blockId`s present in the Trace returned by the Engine for that same Flow and Facts.

**Validates: Requirements 7.10**

### Property 27: Claim required-fact requests

For any Claim_App Case in which a Required_Fact (date of loss, roof photo, or any other Required_Fact declared by `flows/claim.flow.json`) is UNKNOWN and no escalation condition is present, Status SHALL be WAITING_INPUT and the request SHALL name that Fact.

**Validates: Requirements 8.3, 8.4**

### Property 28: Claim conflict is specific to date of loss

For any two Source_Accounts, Status SHALL be ESCALATED if and only if their KNOWN date-of-loss values differ; differing inspection-date or reporting-date values alone, with agreeing date-of-loss values, SHALL NOT cause ESCALATED.

**Validates: Requirements 8.5, 8.6**

### Property 29: Handoff preview on escalation

For any Claim_App Case with Status ESCALATED, the Handoff_Preview SHALL be shown and SHALL name the senior-adjuster handoff target recorded in the Trace.

**Validates: Requirements 8.7**

### Property 30: Evidence drawer completeness

For any Fact with a non-empty `evidenceRefs` list, opening the Evidence_Drawer for that Fact SHALL list exactly those evidence references.

**Validates: Requirements 8.8**

### Property 31: Dinner candidate gating by allergy state

For any Dinner_App Case, a Candidate SHALL be displayed if and only if the Flow reaches Stop_Ready, which requires the allergy Fact to be ABSENT and every other Required_Fact to be satisfied; while the allergy Fact is UNKNOWN, Status SHALL be WAITING_INPUT and no Candidate SHALL be displayed; when at least one allergy is declared (KNOWN), the Flow SHALL reach a Stop_Escalate Block with Handoff_Target "human reviewer", Status SHALL be ESCALATED, and no Candidate SHALL be displayed.

**Validates: Requirements 9.4, 9.5, 9.6**

### Property 32: Outstanding requests match missing facts

For any result with Status WAITING_INPUT, the set of outstanding requests shown by Resolve_Missing_Input SHALL equal exactly the missing Fact identifiers recorded at the Stop_Request_Input Block.

**Validates: Requirements 10.1**

### Property 33: Resolve_Missing_Input submission effects

For any outstanding request and any non-empty submitted answer, submitting it SHALL update the named Fact in the current Case, increase `inputRevision` by one, and recompute Status and Trace for that same Case; for any empty or whitespace-only submitted answer, the Fact SHALL remain unchanged and an error SHALL be shown.

**Validates: Requirements 10.2, 10.3, 10.4**

## Error Handling

- **Schema errors** (malformed Flow JSON): `core/schema.validateFlow` returns a tagged error naming the first invalid field path; the Engine refuses to run such a Flow, and the Block_Editor's import surfaces the same error without discarding the currently loaded Flow.
- **Expression parse errors**: `core/expr.parse` returns the character position of the first invalid token; the Block_Editor blocks "approve" on a parse error and shows it inline next to the condition field; the Engine treats a Flow containing an unparseable `If.expression` as a schema-level error (the Flow should never have passed schema validation with an unapproved/invalid expression committed).
- **Acknowledgement errors**: rejected acknowledgements (wrong status, empty `acknowledgedBy`) return a tagged `AckError` and leave `EngineResult` byte-for-byte unchanged; apps surface this as a non-blocking inline message, not a thrown exception.
- **Resolve_Missing_Input validation**: empty/whitespace submissions are rejected client-side before any call into `core/engine`, so no `inputRevision` churn occurs for a rejected submission.
- **Lint failures**: Findings are data, not exceptions; the CLI's only error signal is a non-zero `process.exitCode` when `Finding[]` is non-empty. A Flow that fails schema validation is reported by the CLI as a separate, pre-lint failure (lint assumes schema-valid input, consistent with Property 2).
- **Import/storage failures** (Block_Editor): invalid import payloads and corrupted browser-storage contents are handled identically — validate via `core/schema` first, and on failure retain the in-memory Flow untouched (Property 23).
- **Atomicity failures** (Requirement 4.6): `applyEdit` is a pure function that builds a brand-new `EngineResult` value and only then is it assigned as the Case's current result; if construction throws, the caller's reference to the prior result is never replaced, so no partially-updated state becomes observable by construction of the call site rather than by a rollback mechanism.

## Testing Strategy

**Dual approach.** Unit tests cover concrete examples, UI wiring, and structural/schema facts that do not meaningfully vary with input (block exit definitions, fixed labels, app-level rendering pass-through). Property tests cover the universal behaviors enumerated above — the Engine's core logic, the Expression grammar, Lint, and the cross-app readiness-revocation invariant — using generated Flows, Facts, and edit sequences.

**Property-based testing library.** [fast-check](https://github.com/dubzzz/fast-check) (property-based testing for JavaScript/TypeScript) is used for all property tests, matching the Node 22 / plain ES modules stack already chosen for `core/`. Each property test is configured for a minimum of 100 runs (`fc.assert(fc.property(...), { numRuns: 100 })` or higher where generator cost allows).

**Generators.** `tests/property` defines reusable arbitraries: `arbitraryFact`, `arbitraryFlow` (biased toward lint-passing structures, with a separate `arbitraryFlowWithGap` mutator that deliberately unwires one exit, removes a required-fact check, or detaches a block — used by the L1/L2/L4/L5 lint properties), `arbitraryExpr` and a matching `arbitraryExprText` corpus (including a grammar-breaking mutator for Property 16), and `arbitraryCase`/`arbitraryEditSequence` for the revocation invariant (Property 7) and edit atomicity (Property 8).

**Tagging.** Each property test file includes a comment of the form `// Feature: branchkit, Property {number}: {property text}` directly above the `fc.assert` call, tying the test back to this document.

**Test suite layout** (mirrors Module layout above):
- `tests/unit/` — block-shape tests (Requirement 5.2-5.5, 3.4), fixed-label tests (8.9), initial-state tests (9.3), app-level rendering pass-through (8.10, 8.11, 9.7, 9.8), lint-panel/Test_Run wiring (7.11, 7.12), UI presence checks (7.5-7.7, 8.1, 9.1).
- `tests/property/` — one file per Property 1-33 above, each using fast-check with ≥100 runs.
- `tests/invariants/` — the flagship `test:invariants` suite (Requirement 11.7 / Property 7), generating random lint-passing Flows and random Fact-edit sequences via the shared arbitraries, run with a higher iteration count given the property's centrality to the safety guarantee.
- `fixtures/` — the seven Fixtures F1-F7 from PRD section 8 item 8 (optional extra synthetic fixtures may be added), each asserted against its `expectedStatus` by an example test in `tests/unit/fixtures.test.*`, satisfying Requirement 11.8/11.9 without a separate property.

**Why PBT applies here.** The Engine, Expression Parser/Printer, and Lint are pure functions over structured data (Flow JSON, Fact maps, Expression ASTs) with a large input space and clear universal properties (round-trips, invariants, precedence ordering, Kleene algebra) — a textbook fit for property-based testing. The Block_Editor's visual rendering (colors, icons, layout) and the apps' static labels/data-governance statements are excluded from PBT by design and covered by unit/example tests instead, per the guidance in this workflow.
