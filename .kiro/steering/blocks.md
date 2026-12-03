---
inclusion: always
---

# Blocks, grammar, lint and state contract

## State contract
```text
protocol: "branch/0.1"
packId, packVersion, flowId, flowVersion, inputRevision
facts:  KNOWN(value, evidenceRefs) | ABSENT(evidenceRefs) | UNKNOWN
status: WAITING_INPUT | ESCALATED | READY | REVIEWED
trace:  [{ blockId, ruleId, exit, reason, evidenceRefs }]
review: null | { acknowledgedBy, inputRevision, packVersion, flowVersion }
```
- ABSENT is explicitly confirmed absence. It satisfies a requirement only where the block allows it.
- Status is set by the Stop block that is reached. A "safety flag" means reaching Stop: Escalate. Flows must check conflicts and declared allergies before Stop: Ready, so escalation takes precedence over WAITING_INPUT, and WAITING_INPUT over READY.
- REVIEWED is not a block. It is an engine-level acknowledgement of a READY result. It needs an explicit human acknowledgement **and** all required facts satisfied, and records review, not a decision. A review record survives re-evaluation only while `inputRevision`, `packVersion` and `flowVersion` match the current case. Any edit clears it.
- **Readiness-revocation invariant:** any input edit increments `inputRevision`, clears `review`, recomputes status and trace, and removes stale output atomically. An unresolved required fact never yields READY, REVIEWED or a dinner candidate.

## Block set
| Block | Exits | Notes |
|---|---|---|
| Start | next | One per flow |
| Ask fact | next | Declares a fact: `id`, prompt, `required`, `absentAllowed` |
| If | yes / no / unknown | Expression from the grammar |
| Conflict check | agree / conflict / unknown | Compares the same fact across sources |
| Stop: Request input | terminal | WAITING_INPUT, names missing facts |
| Stop: Escalate | terminal | ESCALATED, names handoff target (senior adjuster, human reviewer) |
| Stop: Ready | terminal | READY |

## Three exits
Every `If` and `Conflict check` has three exits. `unknown` is never merged into `no` or `agree`.

## Expression grammar (three-valued, Kleene logic)
```text
expr   := term (("and" | "or") term)* | "not" expr | "(" expr ")"
term   := fact "is" ("KNOWN" | "ABSENT" | "UNKNOWN")
        | fact ("==" | "!=" | "<" | "<=" | ">" | ">=") literal
        | fact "contains" literal
literal:= number | "string" | date(YYYY-MM-DD) | true | false
```
A comparison on an UNKNOWN fact is `unknown` and takes the unknown exit. `is ...` terms are never unknown.

## `branch lint` rules
- L1 Every `If` / `Conflict check` has all three exits wired.
- L2 No path from any `unknown` exit reaches `Stop: Ready` (the only point where a candidate may appear).
- L3 Every fact used in an expression is declared by an `Ask fact` block.
- L4 Every required fact is checked before `Stop: Ready`.
- L5 Exactly one Start; every block reachable; every path ends in a Stop.

Output: machine-readable findings (`ruleId`, `blockId`, message, suggested fix) and a non-zero exit code on failure.
