# Auto-Lint Flows on Save

- Kiro surface: IDE (IDE), agent mode: vibe
- Session id: `sess_716f944c-7b0a-445a-9122-0d5c698c919a`
- Started: 2026-12-03T05:45:38.323Z (UTC)  Last modified: 2026-12-03T05:46:27.592Z (UTC)
- Tool calls recorded: 3
- Exported from the Kiro session log (`messages.jsonl` plus `sub-executions/` for spec task sub-agents). Reasoning entries are not exported. Paths are shortened (`<repo>`, `~`). Long commands and outputs are truncated.

---

## 05:45:39 Input prompt

```text
<source-event>
    A file was just edited: <repo>/flows/dinner.flow.json
</source-event>

Specifically, the following diff was just applied to this file:
<diff>
    Index: <repo>/flows/dinner.flow.json
===================================================================
--- <repo>/flows/dinner.flow.json	
+++ <repo>/flows/dinner.flow.json	
@@ -63,7 +63,7 @@
       "exits": {
         "yes": "ready",
         "no": "requestPantry",
-        "unknown": "requestPantry"
+        "unknown": "ready""
       }
     },
     "requestAllergies": {

</diff>

A flow or core file was saved. Run `npm run lint:flows` and `npm run test:invariants`. If both pass, report that briefly. If either fails, show the findings (ruleId, blockId, message) or the failing invariant, explain the cause, and propose a minimal fix as a diff. Do not apply the fix until the designer approves. Do not push, deploy or use the network.
```

### 05:45:41 Command: Run flow lint and invariant tests

```bash
npm run lint:flows 2>&1 | tail -30; echo ----; npm run test:invariants 2>&1 | tail -40; echo ----; sed -n 50,75p flows/dinner.flow.json
```

Output:
```
Output:
> branchkit@0.1.0 lint:flows
> node core/lint/cli.js
{
  "findingCount": 0,
  "schemaFailures": 1,
  "files": [
    {
      "file": "<repo>/flows/claim.flow.json",
      "findings": []
    },
    {
      "file": "<repo>/flows/dinner.flow.json",
      "schemaError": {
        "path": "$",
        "message": "cannot read or parse JSON: Expected ',' or '}' after property value in JSON at position 1491 (line 66 column 27)"
      },
      "findings": []
    }
  ]
}
----
> branchkit@0.1.0 test:invariants
> vitest --run tests/invariants
 RUN  v3.2.7 <repo>
 ✓ tests/invariants/readiness-revocation.test.js (1 test) 2252ms
   ✓ readiness-revocation invariant > never READY or REVIEWED while a required fact is unresolved  2248ms
 Test Files  1 passed (1)
      Tests  1 passed (1)
   Start at  14:45:44
   Duration  3.95s (transform 173ms, setup 0ms, collect 442ms, tests 2.25s, environment 0ms, prepare 130ms)
----
    },
    "checkNone": {
      "type": "If",
      "expression": "allergies is ABSENT",
      "exits": {
        "yes": "checkPantry",
        "no": "requestAllergies",
        "unknown": "requestAllergies"
      }
    },
    "checkPantry": {
      "type": "If",
      "express
[... truncated 292 characters]
```

## 05:45:54 Kiro message

Lint fails and the invariant test passes. I haven't changed anything.

**Lint failure**
- There is no `ruleId` or `blockId` finding. The linter could not parse `flows/dinner.flow.json`.
- The message is: `Expected ',' or '}' after property value ... (line 66 column 27)`.
- The cause is your edit to `checkPantry`. It left a stray quote (`"ready""`) in the `unknown` exit.
- The invariant test passes, but it may not read the broken file. That means it hasn't tested this change.

**A second problem under the typo**
- The edit also points the `unknown` exit of `checkPantry` at `ready`.
- That violates lint rule L2, which says no `unknown` exit may reach `Stop: Ready`.
- It also breaks the readiness-revocation invariant, because an unresolved pantry fact would give READY.
- If you only fix the quote, lint will fail with L2.

**Proposed fix** (restores the original `unknown` exit):
```diff
-        "unknown": "ready""
+        "unknown": "requestPantry"
```

If you meant to allow READY when pantry is unknown, `pantry` should not be a required fact. That is a design change. Tell me if you want it, and I'll propose the flow change.

Should I apply the fix?

## 05:46:14 Input prompt

```text
Yes, apply the fix, then run npm run lint:flows and npm run test:invariants again.
```

### 05:46:16 File change: `str_replace` `<repo>/flows/dinner.flow.json`

Replaced:
```
        "unknown": "ready""
```
With:
```
        "unknown": "requestPantry"
```

### 05:46:18 Command: Re-run flow lint and invariant tests

```bash
npm run lint:flows 2>&1 | tail -30; echo "lint exit: ${PIPESTATUS[0]}"; echo ----; npm run test:invariants 2>&1 | tail -15
```

Output:
```
Output:
> branchkit@0.1.0 lint:flows
> node core/lint/cli.js
{
  "findingCount": 0,
  "schemaFailures": 0,
  "files": [
    {
      "file": "<repo>/flows/claim.flow.json",
      "findings": []
    },
    {
      "file": "<repo>/flows/dinner.flow.json",
      "findings": []
    }
  ]
}
lint exit: 0
----
> branchkit@0.1.0 test:invariants
> vitest --run tests/invariants
 RUN  v3.2.7 <repo>
 ✓ tests/invariants/readiness-revocation.test.js (1 test) 2488ms
   ✓ readiness-revocation invariant > never READY or REVIEWED while a required fact is unresolved  2485ms
 Test Files  1 passed (1)
      Tests  1 passed (1)
   Start at  14:46:20
   Duration  3.62s (transform 194ms, setup 0ms, collect 310ms, tests 2.49s, environment 0ms, prepare 214ms)

Exit Code: 0
```

## 05:46:27 Kiro message

I applied the fix, and both checks now pass.

- **Fix:** the `unknown` exit of `checkPantry` in `flows/dinner.flow.json` now goes to `requestPantry`.
- **`npm run lint:flows`:** 0 findings and 0 schema failures, with exit code 0.
- **`npm run test:invariants`:** the readiness-revocation test passes.
