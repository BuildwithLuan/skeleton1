// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import * as Blockly from "blockly";
import { registerBlocks } from "../../editor/blocks/definitions.js";
import { workspaceToFlow, flowToWorkspace } from "../../editor/storage/workspace.js";
import { parse } from "../../core/expr/index.js";

const NAMES = ["claim", "dinner", "release", "dispatch", "venue"];
const flow = (n) => JSON.parse(readFileSync(resolve(process.cwd(), `flows/${n}.flow.json`), "utf8"));
const ifBlocks = (f) => Object.entries(f.blocks).filter(([, b]) => b.type === "If");
registerBlocks();

describe("conditionText on sample flows", () => {
  it.each(NAMES)("%s: every If expression parses", (n) => {
    for (const [id, b] of ifBlocks(flow(n))) expect(() => parse(b.expression), id).not.toThrow();
  });

  it.each(NAMES)("%s: conditionText, when present, is a non-empty string", (n) => {
    for (const [id, b] of ifBlocks(flow(n))) {
      if ("conditionText" in b) {
        expect(typeof b.conditionText, id).toBe("string");
        expect(b.conditionText.trim().length, id).toBeGreaterThan(0);
      }
    }
  });

  it("the nine approved If blocks carry conditionText", () => {
    const n = NAMES.flatMap((x) => ifBlocks(flow(x)).filter(([, b]) => b.conditionText)).length;
    expect(n).toBe(9);
  });

  it.each(NAMES)("%s: editor round trip keeps conditionText", (n) => {
    const f = flow(n);
    const ws = new Blockly.Workspace();
    flowToWorkspace(ws, f);
    const out = workspaceToFlow(ws, { flowId: f.flowId, flowVersion: f.flowVersion });
    for (const [id, b] of ifBlocks(f)) expect(out.blocks[id].conditionText, id).toBe(b.conditionText);
  });
});
