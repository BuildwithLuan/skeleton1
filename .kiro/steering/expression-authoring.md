---
inclusion: manual
---

# Expression authoring: plain words to grammar

Use this when converting a designer's plain-words condition into the expression grammar. The grammar itself is in `blocks.md`; the parser is `core/expr/parse.js` (exported from `core/expr/index.js`). Kiro does this at authoring time only. Nothing here runs at runtime.

## Rules
- Output only grammar from `blocks.md`: `fact is KNOWN|ABSENT|UNKNOWN`, `fact (== != < <= > >=) literal`, `fact contains literal`, combined with `and`, `or`, `not` and parentheses.
- Keywords are case-sensitive. Fact ids match `[A-Za-z_][A-Za-z0-9_.-]*` and must be declared by an Ask fact block in the same flow. Never invent a fact id.
- Literals: numbers bare (`120`), strings in double quotes (`"roof"`), dates as `YYYY-MM-DD`, booleans `true` / `false`. Do not quote numbers and do not leave strings bare.
- `and` and `or` have equal precedence and chain left to right. Use parentheses whenever a sentence mixes them.
- `fact is ...` terms are never unknown. A comparison or `contains` on an UNKNOWN fact is unknown and takes the `unknown` exit. A plain-words condition that means "we have the value" is `is KNOWN`; one that means "the value is over 30" is a comparison. Do not treat them as the same thing.
- Every `If` needs three exits. Say which block the `unknown` exit should reach (normally a Stop: Request input block naming the missing facts). Never propose routing `unknown` toward Stop: Ready.
- If the sentence is ambiguous (which fact, which threshold, inclusive or not, which date field, what to do when the value is missing), ask. Do not guess.

## Procedure
1. Draft the expression.
2. Check it with the parser, for example `node -e 'import("./core/expr/index.js").then(m=>console.log(JSON.stringify(m.parse(process.argv[1]))))' "<expression>"`. Show the result. If it does not parse, fix it and check again.
3. Show the designer the plain words, the expression and the parse result.
4. Save only after the designer approves. Without approval write nothing to `conditionText` or `expression`. This is the same rule the editor enforces in `editor/blocks/approve.js`.
