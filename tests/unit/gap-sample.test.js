// Intentional-gap sample: examples/gaps/venue-gaps.flow.json is NOT in flows/, so lint:flows and CI skip it.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import * as Blockly from "blockly";
import { validateFlow } from "../../core/schema/index.js";
import { lint } from "../../core/lint/index.js";
import { registerBlocks } from "../../editor/blocks/definitions.js";
import { workspaceToFlow, flowToWorkspace } from "../../editor/storage/workspace.js";
import { testRun } from "../../editor/testrun/index.js";

const read = (p) => JSON.parse(readFileSync(resolve(process.cwd(), p), "utf8"));
const gaps = () => read("examples/gaps/venue-gaps.flow.json");
registerBlocks();

describe("venue-gaps sample", () => {
  it("passes the schema", () => {
    expect(validateFlow(gaps()).ok).toBe(true);
  });

  it("lint reports exactly the two planted gaps (L1 and L2)", () => {
    const found = lint(gaps()).map((f) => `${f.ruleId}:${f.blockId}`).sort();
    expect(found).toEqual(["L1:checkOversize", "L2:checkKey"]);
  });

  it("differs from flows/venue.flow.json only in those two exits", () => {
    const a = read("flows/venue.flow.json");
    const b = gaps();
    expect(lint(a)).toEqual([]);
    expect(b.flowId).toBe("venue-gaps");
    const fixed = structuredClone(b);
    fixed.flowId = a.flowId;
    fixed.blocks.checkOversize.exits.unknown = a.blocks.checkOversize.exits.unknown;
    fixed.blocks.checkKey.exits.unknown = a.blocks.checkKey.exits.unknown;
    expect(fixed).toEqual(a);
  });

  it("round-trips through the editor workspace, gaps included", () => {
    const f = gaps();
    const ws = new Blockly.Workspace();
    flowToWorkspace(ws, f);
    expect(workspaceToFlow(ws, { flowId: f.flowId, flowVersion: f.flowVersion })).toEqual(f);
  });

  it("Test run refuses the flow while an exit is unwired, and never reports READY for unknown facts", () => {
    const r = testRun(gaps(), "expectedGuests = UNKNOWN\ntablesRequested = UNKNOWN\nkeyHolder = UNKNOWN");
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/checkOversize.*unknown.*not wired/);
  });

  it("with only the L2 gap left, the engine backstop turns UNKNOWN facts into WAITING_INPUT", () => {
    const f = gaps();
    f.blocks.checkOversize.exits.unknown = "requestCounts";
    expect(lint(f).map((x) => x.ruleId)).toEqual(["L2"]);
    const r = testRun(f, "expectedGuests = UNKNOWN\ntablesRequested = UNKNOWN\nkeyHolder = UNKNOWN");
    expect(r.ok).toBe(true);
    expect(r.result.status).toBe("WAITING_INPUT");
  });
});
