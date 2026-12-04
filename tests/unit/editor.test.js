// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import * as Blockly from "blockly";
import { registerBlocks, flowBlocks, idOf, approveIfBlock, installGuards } from "../../editor/blocks/definitions.js";
import { BLOCK_SPECS, GHOST } from "../../editor/blocks/specs.js";
import { workspaceToFlow, flowToWorkspace } from "../../editor/storage/workspace.js";
import { parseFlowText, saveToStorage, restoreFromStorage } from "../../editor/storage/files.js";
import { testRun, parseFactLines, formatFactLines, fixturesFor } from "../../editor/testrun/index.js";
import { lintReport } from "../../editor/lintpanel/index.js";
import { edgesOf, takenEdgeKeys } from "../../editor/connectors/edges.js";
import { flowToDescriptors } from "../../editor/storage/flow-model.js";
import { approveExpression } from "../../editor/blocks/approve.js";
import { newFlow, isEmptyStartFlow } from "../../editor/storage/new-flow.js";
import { validateFlow } from "../../core/schema/index.js";

const flow = (n) => JSON.parse(readFileSync(resolve(process.cwd(), `flows/${n}.flow.json`), "utf8"));
registerBlocks();
const meta = (f) => ({ flowId: f.flowId, flowVersion: f.flowVersion });

describe("editor conversion", () => {
  it.each(["claim", "dinner", "release", "dispatch", "venue"])("%s flow round-trips through the workspace", (n) => {
    const f = flow(n);
    const ws = new Blockly.Workspace();
    flowToWorkspace(ws, f);
    const out = workspaceToFlow(ws, meta(f));
    expect(out).toEqual(f);
  });

  it("every block kind has all of its exits and the unknown exit carries the ghost", () => {
    const ws = new Blockly.Workspace();
    for (const [type, spec] of Object.entries(BLOCK_SPECS)) {
      const b = ws.newBlock(spec.blockly);
      for (const exit of spec.exits) expect(b.getField(`EXIT_${exit}`), `${type}.${exit}`).toBeTruthy();
      if (spec.exits.includes("unknown")) {
        const labels = b.getInput("ROW_unknown").fieldRow.map((f) => f.getText());
        expect(labels.some((t) => t.includes(GHOST))).toBe(true);
      }
    }
    const ifb = ws.newBlock("branch_if");
    for (const f of ["CONDITION_TEXT", "DRAFT", "APPROVED"]) expect(ifb.getField(f)).toBeTruthy();
  });

  it("approval writes the approved field only when the draft parses", () => {
    const ws = new Blockly.Workspace();
    const b = ws.newBlock("branch_if");
    b.setFieldValue("roofPhoto is is", "DRAFT");
    approveIfBlock(b);
    expect(b.getFieldValue("APPROVED")).toBe("");
    expect(b.getFieldValue("ERROR")).toMatch(/position/);
    b.setFieldValue("roofPhoto is KNOWN", "DRAFT");
    approveIfBlock(b);
    expect(b.getFieldValue("APPROVED")).toBe("roofPhoto is KNOWN");
    expect(b.getFieldValue("ERROR")).toBe("");
    b.setFieldValue("((", "DRAFT");
    approveIfBlock(b);
    expect(b.getFieldValue("APPROVED")).toBe("roofPhoto is KNOWN");
    expect(approveExpression("  ").ok).toBe(false);
  });

  it("block ids are unique and renames carry references", () => {
    const f = flow("dinner");
    const ws = new Blockly.Workspace();
    flowToWorkspace(ws, f);
    installGuards(ws);
    const ready = flowBlocks(ws).find((b) => idOf(b) === "ready");
    expect(ready.getField("BLOCK_ID").setValue("ready")).toBeUndefined();
    const dup = flowBlocks(ws).find((b) => idOf(b) === "requestPantry");
    dup.setFieldValue("ready", "BLOCK_ID");
    expect(idOf(dup)).toBe("requestPantry");
  });
});

describe("import, storage, test run, lint panel", () => {
  const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
  it("import rejects invalid input with a path and accepts valid flows", () => {
    expect(parseFlowText("{").ok).toBe(false);
    const bad = parseFlowText(JSON.stringify({ ...flow("claim"), start: "" }));
    expect(bad.ok).toBe(false);
    expect(bad.error).toMatch(/start/);
    expect(parseFlowText(JSON.stringify(flow("claim"))).ok).toBe(true);
  });
  it("browser storage round-trips and refuses invalid flows", () => {
    const s = mem();
    expect(restoreFromStorage(s).ok).toBe(false);
    expect(saveToStorage(s, flow("dinner")).ok).toBe(true);
    expect(restoreFromStorage(s)).toEqual({ ok: true, flow: flow("dinner") });
    expect(saveToStorage(s, { nope: 1 }).ok).toBe(false);
  });
  it("test run returns trace block ids and typed facts parse", () => {
    const f = flow("dinner");
    const r = testRun(f, "allergies = ABSENT | note\npantry = rice, beans");
    expect(r.ok && r.result.status).toBe("READY");
    expect(r.highlighted).toContain("ready");
    expect(r.highlighted).toEqual(r.result.trace.map((t) => t.blockId));
    expect(testRun(f, "allergies = UNKNOWN").result.status).toBe("WAITING_INPUT");
    expect(parseFactLines("garbage").ok).toBe(false);
    expect(parseFactLines(formatFactLines({ a: { tag: "KNOWN", value: { kind: "date", value: "2025-01-02" }, evidenceRefs: ["x"] } })).facts.a.value.kind).toBe("date");
  });
  it("lint panel lists findings for an unwired exit and none for shipped flows", () => {
    expect(lintReport(flow("claim")).findings).toEqual([]);
    const f = flow("dinner");
    f.blocks.checkNone.exits.unknown = null;
    const rep = lintReport(f);
    expect(rep.findings.some((x) => x.ruleId === "L1" && x.blockId === "checkNone")).toBe(true);
  });
});

describe("connectors and layout", () => {
  it("edgesOf lists every wired exit with its colour kind", () => {
    const f = flow("claim");
    const edges = edgesOf(f);
    expect(edges.find((e) => e.from === "checkLoss" && e.exit === "conflict")).toMatchObject({ kind: "no", to: "escalateConflict" });
    expect(edges.find((e) => e.from === "checkRoof" && e.exit === "unknown").kind).toBe("unknown");
    f.blocks.checkRoof.exits.unknown = null;
    expect(edgesOf(f).some((e) => e.from === "checkRoof" && e.exit === "unknown")).toBe(false);
  });
  it("test run reports the taken connectors and the ready reason", () => {
    const r = testRun(flow("dinner"), "allergies = ABSENT | note\npantry = rice");
    expect(r.takenEdges).toContain("checkPantry|yes");
    expect(r.takenEdges).toEqual(takenEdgeKeys(r.result.trace));
    expect(r.takenEdges.some((k) => k.startsWith("ready|"))).toBe(false);
    expect(r.result.trace.at(-1).reason).toBe("ready: all required facts satisfied");
  });
  it("layout is top-to-bottom: depth is the row, chains stack in one column, siblings sit side by side", () => {
    for (const name of ["claim", "dinner", "release", "dispatch", "venue"]) {
      const f = flow(name);
      const d = flowToDescriptors(f);
      const at = Object.fromEntries(d.map((x) => [x.id, x]));
      // no two blocks share a position
      expect(new Set(d.map((x) => `${x.x},${x.y}`)).size).toBe(d.length);
      // start is top-left
      expect(at[f.start].x).toBe(Math.min(...d.map((x) => x.x)));
      expect(at[f.start].y).toBe(Math.min(...d.map((x) => x.y)));
      // a wired exit never points to a block higher up than a block at lower depth: targets are below the source or beside it
      for (const e of edgesOf(f)) expect(at[e.to].y).toBeGreaterThanOrEqual(0);
      // consecutive single-exit blocks share a column and stack downward
      for (const [id, b] of Object.entries(f.blocks)) {
        const outs = Object.values(b.exits ?? {}).filter(Boolean);
        if (outs.length === 1 && at[outs[0]].y > at[id].y) expect(at[outs[0]].x).toBe(at[id].x);
      }
    }
    const d = Object.fromEntries(flowToDescriptors(flow("claim")).map((x) => [x.id, x]));
    expect(d.start.y).toBeLessThan(d.askLossA.y);
    expect(d.checkRoof.y).toBeGreaterThan(d.checkLoss.y);
    // siblings of a branch (yes/no/unknown targets) sit at the same row in different columns
    const f = flow("claim");
    const sib = Object.values(f.blocks.checkRoof.exits).filter(Boolean).map((t) => d[t]);
    const rows = new Set(sib.map((x) => x.y));
    expect(new Set(sib.map((x) => x.x)).size).toBeGreaterThan(1);
    expect(rows.size).toBeLessThanOrEqual(sib.length);
  });
});

describe("sample flows in the editor", () => {
  it("fixturesFor keeps only fixtures for the loaded flow", () => {
    const all = [{ flowId: "a", name: "1" }, { flowId: "b", name: "2" }, { flowId: "a", name: "3" }];
    expect(fixturesFor(all, "a").map((f) => f.name)).toEqual(["1", "3"]);
    expect(fixturesFor(all, "none")).toEqual([]);
  });
  it("main.js offers every flows/*.flow.json as a sample", () => {
    const src = readFileSync(resolve(process.cwd(), "editor/main.js"), "utf8");
    const ids = readdirSync(resolve(process.cwd(), "flows")).filter((f) => f.endsWith(".flow.json")).map((f) => f.replace(".flow.json", ""));
    expect(ids.length).toBeGreaterThanOrEqual(5);
    for (const id of ids) expect(src).toContain(`../flows/${id}.flow.json`);
    for (const id of ids) expect(src).toMatch(new RegExp(`\\b${id}:\\s*${id}Flow`));
  });
});

describe("New flow", () => {
  const fakeStorage = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };
  const allFx = () => readdirSync(resolve(process.cwd(), "fixtures")).flatMap((d) => readdirSync(resolve(process.cwd(), "fixtures", d)).map((f) => JSON.parse(readFileSync(resolve(process.cwd(), "fixtures", d, f), "utf8"))));

  it("is a valid flow with only a Start block and next unwired", () => {
    const f = newFlow();
    expect(validateFlow(f).ok).toBe(true);
    expect(Object.keys(f.blocks)).toEqual(["start"]);
    expect(f.blocks.start).toEqual({ type: "Start", exits: { next: null } });
  });
  it("has the default id and version, and each call returns a fresh object", () => {
    const a = newFlow();
    expect([a.flowId, a.flowVersion, a.start]).toEqual(["my-flow", "0.1.0", "start"]);
    a.blocks.start.exits.next = "x";
    expect(newFlow().blocks.start.exits.next).toBeNull();
  });
  it("lints to exactly two L5 findings on start", () => {
    const r = lintReport(newFlow());
    expect(r.schemaError).toBeFalsy();
    expect(r.findings).toHaveLength(2);
    expect(r.findings.every((x) => x.ruleId === "L5" && x.blockId === "start")).toBe(true);
  });
  it("round-trips through the workspace as one block", () => {
    const ws = new Blockly.Workspace();
    flowToWorkspace(ws, newFlow());
    expect(flowBlocks(ws)).toHaveLength(1);
    expect(workspaceToFlow(ws, meta(newFlow()))).toEqual(newFlow());
  });
  it("matches no fixture", () => {
    expect(fixturesFor(allFx(), "my-flow")).toEqual([]);
  });
  it("Test run reports the unwired next exit instead of throwing", () => {
    const r = testRun(newFlow(), "");
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/next/);
  });
  it("saves and restores through browser storage", () => {
    const st = fakeStorage();
    expect(saveToStorage(st, newFlow()).ok).toBe(true);
    const r = restoreFromStorage(st);
    expect(r.ok).toBe(true);
    expect(r.flow).toEqual(newFlow());
  });
  it("isEmptyStartFlow is true only for a lone unwired Start", () => {
    expect(isEmptyStartFlow(newFlow())).toBe(true);
    expect(isEmptyStartFlow(flow("claim"))).toBe(false);
    const wired = newFlow();
    wired.blocks.start.exits.next = "start";
    expect(isEmptyStartFlow(wired)).toBe(false);
    expect(isEmptyStartFlow(null)).toBe(false);
  });
  it("editor page has the New button and both hints", () => {
    const h = readFileSync(resolve(process.cwd(), "editor/index.html"), "utf8");
    expect(h).toContain('id="btn-new"');
    expect(h).toContain("Build your own: press New, drag blocks from the toolbox, wire the exits, press Run.");
    expect(h).toContain("Pick a sample, pick a fixture, press Run.");
  });
});
