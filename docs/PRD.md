# BranchKit PRD (v0.2, 2026-12-03)

> Status: confirmed by the builder on 2026-12-03 (KST). Drafted with Claude as a writing aid from the builder's decisions; not produced by Kiro. Kiro turns this PRD into the spec under `.kiro/specs/` and implements it.

This is the planning document confirmed before the build. Section 11 (demo storyboard) and the appendix (plan and credit budget, pre-publication checklist) record the plan at that time, not the current state. The current state is in README.md and docs/kiro-evidence/.

## 1. One line

BranchKit is a skeleton for building **stop-aware decision flows**: you assemble a procedure from blocks, and the same deterministic engine runs it. Every condition has three exits (yes / no / **unknown**), so missing information can never silently pass to "ready". The builder authors and repairs flows **together with Kiro**.

Two different apps are built from the same skeleton:

- `apps/claim` - Property claim triage assistant (synthetic data only)
- `apps/dinner` - Dinner menu picker

## 2. Users

| Role | Does what | Where |
|---|---|---|
| Flow designer | Assembles and repairs flows with the block editor and Kiro | Block editor + Kiro IDE/CLI |
| Operator | Fills in facts, sees the status, trace and handoff | `apps/claim`, `apps/dinner` |
| Judge | Opens the static build, runs the fixtures, reads the trace | GitHub Pages build or local `npm` commands |

## 3. Core idea and non-goals

**Runtime has no AI.** The engine executes only approved, structured flow JSON. Same input, same output, same trace.

**Kiro is the AI at authoring time**, with two jobs:

1. **(Primary) Gap finding.** Kiro and the `branch lint` checker find conditions whose exits are not all wired, and any path where an UNKNOWN fact can reach READY / REVIEWED / a dinner candidate. Kiro proposes the blocks that close the gap.
2. **(Secondary) Text to expression.** The designer writes a condition in plain words on a block; Kiro converts it to the fixed expression grammar (section 5). The converted expression is saved only after the designer approves it.

**Non-goals:** runtime LLM calls; model training; eligibility, coverage, payout or fraud decisions; food-safety assurance; servers, accounts or databases; real cases, employer material or unpublished patent material.

## 4. State contract (from the builder's design)

```text
protocol: "branch/0.1"
packId, packVersion, flowId, flowVersion, inputRevision
facts:  KNOWN(value, evidenceRefs) | ABSENT(evidenceRefs) | UNKNOWN
status: WAITING_INPUT | ESCALATED | READY | REVIEWED
trace:  [{ blockId, ruleId, exit, reason, evidenceRefs }]
review: null | { acknowledgedBy, inputRevision, packVersion, flowVersion }
```

- ABSENT = explicitly confirmed absence. It satisfies a requirement only where the block allows it.
- Safety or conflict flags → ESCALATED; otherwise unmet requirements → WAITING_INPUT; otherwise READY.
- REVIEWED is not a block. It is an engine-level acknowledgement of a READY result: it needs an explicit human acknowledgement **and** all required facts satisfied, and records review, not a decision. A review record survives re-evaluation only while its `inputRevision`, `packVersion` and `flowVersion` match the current case; any edit clears it.
- **Readiness-revocation invariant:** any input edit increments `inputRevision`, clears `review`, recomputes status and trace, and removes stale output atomically. An unresolved required fact never yields READY, REVIEWED or a dinner candidate.

## 5. Blocks and expression grammar

### Blocks (minimum set)

| Block | Exits | Notes |
|---|---|---|
| Start | next | One per flow |
| Ask fact | next | Declares a fact: `id`, prompt, `required`, `absentAllowed` |
| If | yes / no / unknown | Expression from the grammar below |
| Conflict check | agree / conflict / unknown | Compares the same fact across sources (e.g. date of loss per account) |
| Stop: Request input | terminal | → WAITING_INPUT, names the missing facts |
| Stop: Escalate | terminal | → ESCALATED, names the handoff target (senior adjuster, human reviewer) |
| Stop: Ready | terminal | → READY |

### Expression grammar (three-valued)

```text
expr   := term (("and" | "or") term)* | "not" expr | "(" expr ")"
term   := fact "is" ("KNOWN" | "ABSENT" | "UNKNOWN")
        | fact ("==" | "!=" | "<" | "<=" | ">" | ">=") literal
        | fact "contains" literal
literal:= number | "string" | date(YYYY-MM-DD) | true | false
```

Evaluation follows Kleene logic: a comparison on an UNKNOWN fact is `unknown`; `unknown` takes the **unknown** exit. `is ...` terms are never unknown.

### `branch lint` rules (the checker the hook runs)

- L1 Every `If` / `Conflict check` has all three exits wired.
- L2 No path from any `unknown` exit reaches `Stop: Ready` (the only point where a candidate may appear).
- L3 Every fact used in an expression is declared by an `Ask fact` block.
- L4 Every required fact is checked before `Stop: Ready`.
- L5 Exactly one Start; every block reachable; every path ends in a Stop.

Output: machine-readable findings (`ruleId`, `blockId`, message, suggested fix) plus a non-zero exit code on failure.

## 6. Repository layout

```text
core/        engine, flow interpreter, expression parser, lint, shared UI parts
editor/      Blockly-based block editor + in-editor test run (path highlight)
apps/claim/  claim triage UI
apps/dinner/ dinner picker UI
flows/       claim.flow.json, dinner.flow.json (versioned)
fixtures/    synthetic acceptance fixtures
tests/       unit, invariant, property-based tests
.kiro/       specs, steering, hooks
docs/        PRD, kiro-evidence/ (logs without secrets)
README.md  LICENSE (MIT)
```

Stack: Node 22, plain ES modules, Vite for the static build, Google Blockly (Apache-2.0). No server.

## 7. Feature requirements

### 7.1 Block editor (shared)
- Load / save flow JSON (export, import, browser storage).
- Condition blocks show three colored exits; UNKNOWN uses a ghost icon (light Halloween theme).
- A text field on `If` holds the plain-words condition and the approved expression separately.
- **Test run:** pick a fixture or type facts; the visited path lights up on the blocks; the trace is shown beside it.
- Lint panel shows L1-L5 findings and links to the offending block.

### 7.2 apps/claim
- Source-account table: per account, separate **date of loss**, inspection date, reporting date, with evidence refs.
- Only accounts that disagree on the **same date of loss** trigger the conflict. Different inspection or reporting dates alone do not.
- Evidence drawer per fact; senior-adjuster handoff preview on ESCALATED.
- READY is labelled "Investigation checklist ready".
- Example rules: missing date of loss → WAITING_INPUT; missing roof photo → WAITING_INPUT (request); conflicting loss dates → ESCALATED.

### 7.3 apps/dinner
- Pantry entry and preference controls; the allergy answer starts at UNKNOWN.
- Allergies UNKNOWN → no candidate (WAITING_INPUT). Any declared allergy → `Stop: Escalate` to "human reviewer" (ESCALATED), no automatic candidate. Allergies explicitly ABSENT + required facts complete → `Stop: Ready`, candidate shown.

### 7.4 Shared "Resolve missing input" control
- Shows the outstanding request, takes a typed answer or source reference, resumes the current revision (no new case).

## 8. Acceptance checks

1. Missing loss date → WAITING_INPUT.
2. Conflicting accounts of the same loss date → ESCALATED; differing inspection/reporting dates alone → not ESCALATED.
3. Unknown allergies → no candidate; declared allergy → human review; ABSENT allergies + complete → candidate.
4. From a complete case in either app, setting a required fact to UNKNOWN immediately revokes READY/REVIEWED; dinner removes the stale candidate.
5. Traces show evidence and reason; output records protocol, pack and flow versions.
6. `branch lint` fails a flow with an unwired unknown exit and passes after the fix.
7. Property test: for random flows that pass lint and random fact assignments, a required UNKNOWN fact never yields READY or REVIEWED.
8. The seven acceptance fixtures F1-F7 pass:
   - F1 claim, date of loss UNKNOWN → WAITING_INPUT
   - F2 claim, roof photo UNKNOWN → WAITING_INPUT
   - F3 claim, two accounts give different dates of loss → ESCALATED
   - F4 claim, same date of loss, different inspection/reporting dates, all complete → READY
   - F5 dinner, allergies UNKNOWN → WAITING_INPUT, no candidate
   - F6 dinner, allergy declared → ESCALATED (human reviewer), no candidate
   - F7 dinner, allergies ABSENT and complete → READY, candidate shown

Commands: `npm install`, `npm run dev:claim`, `npm run dev:dinner`, `npm run dev:editor`, `npm run build`, `npm test`, `npm run test:invariants`, `npm run lint:flows`.

## 9. How Kiro is used (to be proven, not claimed)

| Kiro feature | Use | Evidence to capture |
|---|---|---|
| Spec (requirements in EARS, design, tasks) | Generated from this PRD; tasks drive implementation | `.kiro/specs/branchkit/*`, task completion history |
| Steering | Block schema, expression grammar, safety non-goals | `.kiro/steering/*.md` |
| Agent hook | On flow or `core/` change: run `npm run lint:flows` and `npm run test:invariants`; on failure, Kiro proposes a fix | Recorded mutation → fail → repair → pass |
| EARS ↔ block | Spec requirement such as "WHEN allergy is UNKNOWN THE SYSTEM SHALL NOT produce a candidate" maps to blocks | Side-by-side in demo |
| Kiro CLI | Repeatable task runs and transcripts | `docs/kiro-evidence/` (no secrets) |

Only features that actually ran are described in the submission.

## 11. Demo storyboard (under 3 minutes)

| Time | Footage |
|---|---|
| 0:00-0:15 | One skeleton, two apps |
| 0:15-0:50 | Editor: a flow with a leaking unknown exit; hook runs lint; Kiro proposes the fix; approve |
| 0:50-1:20 | Claim: missing date, conflicting loss accounts, evidence, handoff |
| 1:20-1:50 | Dinner: unknown allergies, explicit absence, declared-allergy review |
| 1:50-2:15 | Edit a complete case; readiness and stale output disappear |
| 2:15-2:30 | Spec ↔ block, repo layout, how to run |

## 12. Provenance and open items

- The concept is the builder's own, created within the build window (from 2026-10-30). There was no earlier prototype and no earlier work. Before Kiro credits were available, the builder only experimented with the idea using Claude (a non-Kiro AI); no code, tests or scenarios from that came into this repository. Kiro built everything from scratch from this PRD. Claude assisted with reasoning and drafting this PRD.
- Third-party: Google Blockly (Apache-2.0). Repository license: MIT.

## Appendix: original planning notes (historical)

These notes record the plan before the build. They are not the current state; see README.md and docs/kiro-evidence/.

### Plan and Kiro credit budget (4,000 credits; formerly section 10)

| Phase | Work | Tool | Budget |
|---|---|---|---|
| 0 | PRD (this file), workspace, install IDE | Claude, none | 0 |
| 1 | Spec + steering from this PRD; builder review | Kiro IDE | 10% |
| 2 | `core/`: flow interpreter, expression parser, lint, invariant + property tests | Kiro IDE/CLI | 25% |
| 3 | Measure actual usage; re-scope | builder | - |
| 4 | Block editor + test run highlight | Kiro IDE | 25% |
| 5 | `apps/claim`, `apps/dinner` | Kiro IDE/CLI | 15% |
| 6 | Hook demo: mutation → fail → repair → pass, recorded | Kiro IDE | 5% |
| 7 | README, static build check | Kiro | 5% |
| - | Reserve | - | 15% |

Internal deadline: phases 2-5 done by 2026-12-04 evening KST. Submission deadline: 2026-12-05 07:00 KST.

Cut order if over budget: evidence drawer detail → theme polish → dinner preference controls → text-to-expression UI (keep it in Kiro only).

### Pre-publication checklist (formerly section 13)

No push, deploy, video publication or Devpost submission until the builder approves after this checklist:

- [x] Synthetic data only; no employer, case or patent material
- [x] Third-party licenses listed; LICENSE present
- [x] No secrets in the repo or `docs/kiro-evidence/`
- [x] README: prerequisites, install, both launches, tests, fixture walkthrough, limitations, provenance
- [x] Kiro evidence describes only what actually ran
- [ ] Builder approval recorded → push to `BuildwithLuan/skeleton1`, GitHub Pages, public YouTube video
