# Agent hook run 01: mutation, fail, repair, pass (2026-12-03)

Transcript excerpt exported from the Kiro IDE session logs for the hook `.kiro/hooks/lint-and-invariants-on-save.kiro.hook`. Paths are shortened to `<repo>`. The mutation was typed in the Kiro IDE editor and saved; it set the `unknown` exit of `checkPantry` in `flows/dinner.flow.json` to `ready` (and left a stray quote). Claude, operating the Kiro IDE on the builder's instruction, typed the mutation and the approval message ("Yes, apply the fix..."). Kiro diagnosed, proposed and applied the fix. Saving the fix triggered the hook again (session 2), which reported both checks passing.

## Session 1 (hook trigger)

**Input:** [hook trigger] file saved: flows/dinner.flow.json (diff attached by Kiro)

**Kiro ran:** `npm run lint:flows 2>&1 | tail -30; echo ----; npm run test:invariants 2>&1 | tail -40; echo ----; sed -n 50,75p flows/dinner.flow.json`

**Kiro:**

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

**Input:** Yes, apply the fix, then run npm run lint:flows and npm run test:invariants again.

**Kiro ran:** `npm run lint:flows 2>&1 | tail -30; echo "lint exit: ${PIPESTATUS[0]}"; echo ----; npm run test:invariants 2>&1 | tail -15`

**Kiro:**

I applied the fix, and both checks now pass.

- **Fix:** the `unknown` exit of `checkPantry` in `flows/dinner.flow.json` now goes to `requestPantry`.
- **`npm run lint:flows`:** 0 findings and 0 schema failures, with exit code 0.
- **`npm run test:invariants`:** the readiness-revocation test passes.

## Session 2 (hook trigger)

**Input:** [hook trigger] file saved: flows/dinner.flow.json (diff attached by Kiro)

**Kiro ran:** `npm run lint:flows 2>&1 | tail -40; echo "=== INVARIANTS ==="; npm run test:invariants 2>&1 | tail -40`

**Kiro:**

`npm run lint:flows` and `npm run test:invariants` both pass. Lint reported 0 findings for `claim.flow.json` and `dinner.flow.json`, and the readiness-revocation test passed.

The edit fixed the JSON syntax error in `dinner.flow.json`. It also changed the `unknown` exit from `ready` to `requestPantry`, so an unknown fact no longer reaches Stop: Ready.

