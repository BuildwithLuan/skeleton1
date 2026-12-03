# Fix Editor Auto-Layout For Readability

- Kiro surface: CLI (non-interactive CLI task run), agent mode: vibe
- Session id: `sess_79880924-f4f6-4d56-8524-67248cf0b2e5`
- Started: 2026-12-03T05:42:03.836Z (UTC)  Last modified: 2026-12-03T05:43:04.744Z (UTC)
- Tool calls recorded: 5
- Exported from the Kiro session log (`messages.jsonl` plus `sub-executions/` for spec task sub-agents). Reasoning entries are not exported. Paths are shortened (`<repo>`, `~`). Long commands and outputs are truncated.

---

## 05:42:04 Input prompt

```text
Read .kiro/steering/*.md and editor/. Reviewer finding from a 1400x900 headless screenshot after loading the claim sample: zoom-to-fit shrinks the flow so far that block text is unreadable, because the long chain of Ask_Fact blocks is laid out left to right in one row. Change the editor auto-layout to top-to-bottom: graph depth becomes the row, siblings at the same depth are placed side by side; consecutive single-exit blocks (a linear chain) stack vertically in one column. Then fit with a minimum zoom of 0.6 (if the flow is larger, keep 0.6 and let the user scroll, positioning the Start block at top-left). Block text must be readable at 1400x900 for both claim and dinner samples. Keep connectors, path highlight and existing tests working; update layout tests. Never push, deploy, publish, change git remotes or config, or use the network. Run npm test and npm run build before finishing and print a short report.
```

### 05:42:06 Command

```bash
cd "<repo>"; ls .kiro/steering editor tests; wc -l editor/* ; cat package.json; git status --short | head
```

Output:
```
Output:
.kiro/steering:
blocks.md
product.md
safety.md

editor:
blocks
connectors
index.html
lintpanel
main.js
storage
testrun
theme.css

tests:
invariants
property
unit
      0 editor/blocks
wc: editor/blocks: Is a directory
wc: editor/connectors: Is a directory
wc: editor/lintpanel: Is a directory
wc: editor/storage: Is a directory
wc: editor/testrun: Is a directory
      0 editor/connectors
     37 editor/index.html
      0 editor/lintpanel
    178 editor/main.js
      0 editor/storage
      0 editor/testrun
     46 editor/theme.css
    261 total
{
  "name": "branchkit",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "license": "MIT",
  "engines": { "node": ">=22" },
  "scripts": {
    "dev:claim": "vite --config vite.config.js --open /apps/claim/index.html",
    "dev:dinner": "vite --config vite.config.js --open /apps/dinner/index.html",
    "dev:editor": "vite --config vite.config.js --open /editor/index.html",
    "build": "vite build --config vite.config.js",
    "test": "vitest --run",
    "test:invariants": "vitest --run tests/invariants",
    "lint:flows": "node core/lint/cli.js"
  },
  "dependencies": { "blockly": "^11.0.0", "vite": "^6.0.0" },
  "devDepe
[... truncated 184 characters]
```

### 05:42:08 Command

```bash
cd "<repo>"; find editor tests -type f | xargs wc -l; cat editor/main.js editor/theme.css editor/index.html; grep -rli layout editor tests
```

Output:
```
Output:
   66 editor/connectors/overlay.js
   22 editor/connectors/edges.js
    0 editor/lintpanel/.gitkeep
   10 editor/lintpanel/index.js
   98 editor/storage/flow-model.js
   39 editor/storage/files.js
    0 editor/storage/.gitkeep
   64 editor/storage/workspace.js
  178 editor/main.js
    0 editor/testrun/.gitkeep
   60 editor/testrun/index.js
   16 editor/blocks/approve.js
    0 editor/blocks/.gitkeep
   36 editor/blocks/specs.js
  181 editor/blocks/definitions.js
   46 editor/theme.css
   37 editor/index.html
    0 tests/invariants/.gitkeep
   96 tests/invariants/readiness-revocation.test.js
   55 tests/property/l2.property.test.js
    0 tests/property/.gitkeep
  131 tests/unit/engine.test.js
   85 tests/unit/acceptance.test.js
  108 tests/unit/expr-evaluate.test.js
   20 tests/unit/model.test.js
    7 tests/unit/smoke.test.js
  104 tests/unit/apps.test.js
   62 tests/unit/expr-parse.test.js
   95 tests/unit/schema.test.js
   32 tests/unit/expr-print.test.js
  101 tests/unit/lint.test.js
   27 tests/unit/fixtures.test.js
  133 tests/unit/editor.test.js
 1909 total
// Editor entry: wires toolbar, If-field approval (inside blocks), Test_Run and lint panel.
// No network and no 
[... truncated 11698 characters]
```

### 05:42:11 Command

```bash
cd "<repo>"; cat editor/storage/flow-model.js editor/storage/workspace.js editor/connectors/*.js; grep -n -i -B3 -A25 layout tests/unit/editor.test.js; sed -n 1,181p editor/blocks/definitions.js | grep -n -i "input\|connection\|Previous\|Next" | head -40
```

Output:
```
Output:
// Pure conversion between Flow JSON and editor block descriptors. No Blockly import.
// Descriptor: { id, type, props, exits, x, y }
//   props per type: Ask_Fact {factId, prompt, required, absentAllowed}; If {expression, conditionText};
//   Conflict_Check {factId, sources[]}; Stop_Request_Input {missing[]}; Stop_Escalate {handoffTarget}
import { BLOCK_SPECS } from "../blocks/specs.js";

const GAP_X = 70;
// Approximate rendered block widths (px); column x = sum of previous column widths + gaps.
const WIDTH = { Start: 130, Ask_Fact: 360, If: 320, Conflict_Check: 280, Stop_Request_Input: 240, Stop_Escalate: 220, Stop_Ready: 150 };
const GAP_Y = 30;
// Approximate rendered block heights (px) so stacked blocks in a column do not overlap.
const HEIGHT = { Start: 90, Ask_Fact: 190, If: 290, Conflict_Check: 220, Stop_Request_Input: 80, Stop_Escalate: 80, Stop_Ready: 60 };

const propsOf = (b) => {
  switch (b.type) {
    case "Ask_Fact": return { factId: b.id, prompt: b.prompt, required: b.required, absentAllowed: b.absentAllowed };
    case "If": return { expression: b.expression, conditionText: typeof b.conditionText === "string" ? b.conditionText : "" };
    case "Conflict_C
[... truncated 13932 characters]
```

### 05:42:39 Command

```bash
cd "<repo>"; python3 - <<'E'
import re
p='editor/storage/flow-model.js'
s=open(p).read()
a=s.index('/** Columns by graph depth')
b=s.index('/** @param {object} flow a schema-valid')
new='''/**
 * Top-to-bottom layout. Row = graph depth (breadth-first from start). The first wired exit of a block
 * keeps its column, so a linear chain stacks vertically in one column; each further exit (and any block
 * whose cell is already taken) opens a new column, so siblings at the same depth sit side by side.
 * Unreachable blocks go to a trailing row.
 */
function layout(flow) {
  const ids = Object.keys(flow.blocks);
  const targets = (id) => Object.values(flow.blocks[id].exits ?? {}).filter((t) => typeof t === "string" && flow.blocks[t]);
  const level = new Map();
  const queue = [];
  if (flow.blocks[flow.start]) { level.set(flow.start, 0); queue.push(flow.start); }
  while (queue.length) {
    const id = queue.shift();
    for (const t of targets(id)) if (!level.has(t)) { level.set(t, level.get(id) + 1); queue.push(t); }
  }
  const maxLevel = Math.max(-1, ...level.values());
  const col = new Map();
  const taken = new Set(); // "row,col"
  let nextCol = 0;
  const place = (id, preferred) => {
    const row = level.get(id);
    let c = preferred;
    if (c === undefined || taken.has(`${row},${c}`)) c = nextCol++;
    taken.add(`${row},${c}`);
    col.set(id, c);
    nextCol = Math.max(nextCol, c + 1);
  };
  // Depth-first so a chain finishes before the next sibling opens a column.
  const walk = (id, preferred) => {
    place(id, preferred);
    let first = true;
    for (const t of targets(id)) {
      if (level.get(t) === level.get(id) + 1 && !col.has(t)) { walk(t, first ? col.get(id) : undefined); first = false; }
    }
  };
  if (level.has(flow.start)) walk(flow.start, 0);
  const rowOf = (id) => (level.has(id) ? level.get(id) : maxLevel + 1);
  for (const id of ids) if (!col.has(id)) place(id, level.has(id) ? undefined : (taken.has(`${maxLevel + 1},0`) ? undefined : 0));
  const colW = new Map(), rowH = new Map();
  for (const id of ids) {
    const t = flow.blocks[id].type;
    colW.set(col.get(id), Math.max(colW.get(col.get(id)) ?? 0, WIDTH[t] ?? 250));
    rowH.set(rowOf(id), Math.max(rowH.get(rowOf(id)) ?? 0, HEIGHT[t] ?? 200));
  }
  const colX = new Map(), rowY = new Map();
  let x = 0;
  for (const c of [...colW.keys()].sort((p, q) => p - q)) { colX.set(c, x); x += colW.get(c) + GAP_X; }
  let y = 0;
  for (const r of [...rowH.keys()].sort((p, q) => 
[... truncated 3989 characters]
```

Output:
```
Output:
    expect(new Set(sib.map((x) => x.x)).size).toBeGreaterThan(1);
    expect(rows.size).toBeLessThanOrEqual(sib.length);
  });
});
});
 ✓ tests/unit/model.test.js (3 tests) 10ms
 ✓ tests/unit/apps.test.js (10 tests) 52ms
 ✓ tests/invariants/readiness-revocation.test.js (1 test) 2655ms
   ✓ readiness-revocation invariant > never READY or REVIEWED while a required fact is unresolved  2652ms

⎯⎯⎯⎯⎯⎯ Failed Suites 1 ⎯⎯⎯⎯⎯⎯⎯

 FAIL  tests/unit/editor.test.js [ tests/unit/editor.test.js ]
Error: Failed to parse source for import analysis because the content contains invalid JS syntax. If you are using JSX, make sure to name the file with the .jsx or .tsx extension.
  Plugin: vite:import-analysis
  File: <repo>/tests/unit/editor.test.js:152:5
  151|    });
  152|  });
  153|  });
     |  ^
  154|  
 ❯ TransformPluginContext._formatLog ../../../Kiroween%202026/src/branchkit/node_modules/vite/dist/node/chunks/dep-Cohbwjf9.js:42852:41
 ❯ TransformPluginContext.error ../../../Kiroween%202026/src/branchkit/node_modules/vite/dist/node/chunks/dep-Cohbwjf9.js:42849:16
 ❯ TransformPluginContext.transform ../../../Kiroween%202026/src/branchkit/node_modules/vite/dist/node/chunks/dep-Cohbwjf9
[... truncated 521 characters]
```

## 05:42:46 Kiro message

Extra closing brace; remove it, then check the actual layout.

### 05:42:48 Command

```bash
cd "<repo>"; python3 - <<'E'
p='tests/unit/editor.test.js'
s=open(p).read().rstrip('\n')
assert s.endswith('});\n});')
s=s[:-4]+'\n'
open(p,'w').write(s)
E
npm test 2>&1 | grep -E "FAIL|Tests|Test Files|✗|×|Error" ; npm run build 2>&1 | tail -4
cat > /tmp/l.mjs <<'E'
import {flowToDescriptors} from "<repo>/editor/storage/flow-model.js";
import fs from "fs";
for (const n of ["claim","dinner"]){const d=flowToDescriptors(JSON.parse(fs.readFileSync(`<repo>/flows/${n}.flow.json`)));
console.log(n, Math.max(...d.map(x=>x.x)), Math.max(...d.map(x=>x.y)));console.log(d.map(x=>`${x.id}:${x.x},${x.y}`).join(" "))}
E
node /tmp/l.mjs; rm /tmp/l.mjs
```

Output:
```
Output:
 Test Files  14 passed (14)
      Tests  116 passed (116)
- Using dynamic import() to code-split the application
- Use build.rollupOptions.output.manualChunks to improve chunking: https://rollupjs.org/configuration-options/#output-manualchunks
- Adjust chunk size limit for this warning via build.chunkSizeWarningLimit.
✓ built in 2.31s
claim 1030 2230
start:0,0 askLossA:0,120 askLossB:0,340 askRoof:0,560 askInspA:0,780 askInspB:0,1000 askRepA:0,1220 askRepB:0,1440 checkLoss:0,1660 checkRoof:0,1910 requestLoss:1030,1910 requestRoof:430,2230 escalateConflict:740,1910 ready:0,2230
dinner 1130 1740
start:0,0 askAllergies:0,120 askPantry:0,340 askPreference:0,560 checkDeclared:0,780 checkNone:430,1100 checkPantry:430,1420 requestAllergies:1130,1100 requestPantry:820,1740 escalateAllergy:0,1100 ready:430,1740


Exit Code: 0
```

## 05:43:04 Kiro message

Auto-layout is now top-to-bottom. `npm test` passes (14 files, 116 tests) and `npm run build` succeeds. I didn't check it in a browser or take a 1400x900 screenshot, so readability at that size is based on the computed layout only.

**Layout (`editor/storage/flow-model.js`)**
- Row is graph depth, found by breadth-first search from Start.
- A block's first wired exit keeps its column, so a linear chain stacks vertically. Each further exit opens a new column, so siblings at the same depth sit side by side.
- Unreachable blocks go to a trailing row.
- Claim now runs about 1030 px wide by 2230 px tall: the 8 Ask_Fact blocks and `checkLoss` stack in column 0, with the branches fanning out below them. Dinner is about 1130 px by 1740 px.

**Fit (`editor/main.js`)**
- Zoom is the fit scale, capped at 1 and floored at 0.6.
- If the flow fits at 0.6 or more, it is centred as before.
- Otherwise it stays at 0.6 and Start is positioned at the top-left, so the user scrolls down. Both samples are taller than a 1400x900 view at 0.6, so both will open this way.

**Connectors (`editor/connectors/overlay.js`)**
Each connector now leaves the source's exit row at its right edge and ends at the top-centre of the target block. Without this, the old right-to-left curves would have looped backwards. Path highlight and the unknown-exit ghost label are unchanged.

**Tests (`tests/unit/editor.test.js`)**
I replaced the old column-based layout test. It checks these properties for both samples:
- No two blocks share a position.
- Start is at the top-left.
- A single-exit block's target stacks in the same column when it sits below.
- Siblings of a branch are in different columns.

The `HEIGHT` and `WIDTH` tables in `flow-model.js` are still estimates of rendered block size, as before. If blocks render taller than the estimates, the gaps between rows will be smaller than intended.

I changed no git config or remotes, did not push, and made no network calls.
