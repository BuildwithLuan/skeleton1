// Feature: branchkit, Property 21: Lint rule L5 - structural well-formedness
// Expected values come from a small reference model written from the property statement.
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { checkL5 } from "../../core/lint/index.js";

const EXITS = { Start: ["next"], Ask_Fact: ["next"], If: ["yes", "no", "unknown"], Conflict_Check: ["agree", "conflict", "unknown"] };

describe("Property 21: L5 structure (acyclic)", () => {
  // Blocks b0..b(n-1); every wired exit points forward (so there are no cycles), or at a block that does not exist.
  const arbBlock = fc.record({
    type: fc.constantFrom("Start", "Ask_Fact", "If", "Conflict_Check", "Stop_Request_Input", "Stop_Escalate", "Stop_Ready"),
    targets: fc.array(fc.oneof({ weight: 6, arbitrary: fc.nat(40) }, { weight: 1, arbitrary: fc.constant("missing") }, { weight: 1, arbitrary: fc.constant("dangling") }), { minLength: 3, maxLength: 3 }),
  });
  const arbGraph = fc.record({ blocks: fc.array(arbBlock, { minLength: 2, maxLength: 9 }), extraStarts: fc.boolean(), noStart: fc.boolean() });

  function build({ blocks: specs, extraStarts, noStart }) {
    const n = specs.length;
    const blocks = {};
    specs.forEach((spec, i) => {
      let type = spec.type;
      if (i === 0) type = noStart ? "Ask_Fact" : "Start";
      else if (type === "Start" && !extraStarts) type = "Ask_Fact";
      const base = { type };
      if (type === "Ask_Fact") Object.assign(base, { id: `f${i}`, prompt: "?", required: false, absentAllowed: false });
      if (type === "If") base.expression = "x is KNOWN";
      if (type === "Conflict_Check") Object.assign(base, { factId: "x", sources: ["a"] });
      if (type === "Stop_Request_Input") base.missing = [];
      if (type === "Stop_Escalate") base.handoffTarget = "human reviewer";
      if (EXITS[type]) {
        base.exits = {};
        EXITS[type].forEach((name, j) => {
          const t = spec.targets[j];
          if (t === "missing") return;
          if (t === "dangling") base.exits[name] = "nowhere";
          else if (i + 1 < n) base.exits[name] = `b${i + 1 + (t % (n - i - 1))}`;
          else base.exits[name] = "nowhere";
        });
      }
      blocks[`b${i}`] = base;
    });
    return { flowId: "f", flowVersion: "1", start: "b0", blocks };
  }

  // Reference model written from the property statement.
  function expected(flow) {
    const ids = Object.keys(flow.blocks);
    const starts = ids.filter((id) => flow.blocks[id].type === "Start");
    const root = flow.blocks[flow.start]?.type === "Start" ? flow.start : starts[0] ?? null;
    const succ = (id) => EXITS[flow.blocks[id].type]?.map((n) => flow.blocks[id].exits[n]).filter((t) => typeof t === "string" && Object.hasOwn(flow.blocks, t)) ?? [];
    const reach = new Set();
    const visit = (id) => { if (reach.has(id)) return; reach.add(id); succ(id).forEach(visit); };
    if (root) visit(root);
    const stops = (id, memo = {}) => memo[id] ??= flow.blocks[id].type.startsWith("Stop") || succ(id).some((s) => stops(s, memo));
    const unreachable = ids.filter((id) => !reach.has(id));
    const noStop = [...reach].filter((id) => !flow.blocks[id].type.startsWith("Stop") && !stops(id));
    const brokenPath = [...reach].filter((id) => {
      const b = flow.blocks[id];
      if (b.type.startsWith("Stop")) return false;
      const wired = EXITS[b.type].map((n) => b.exits[n]).filter((t) => typeof t === "string");
      const plain = b.type === "Start" || b.type === "Ask_Fact";
      return wired.some((t) => !Object.hasOwn(flow.blocks, t)) || (plain && typeof b.exits.next !== "string");
    });
    return { startCount: starts.length, unreachable, noStop, brokenPath };
  }

  it("reports a Start-count finding, one finding per unreachable block, and findings for paths that do not end in a Stop, and nothing otherwise", () => {
    fc.assert(fc.property(arbGraph, (g) => {
      const flow = build(g);
      const e = expected(flow);
      const findings = checkL5(flow);
      expect(findings.every((f) => f.ruleId === "L5" && f.suggestedFix)).toBe(true);
      const startFindings = findings.filter((f) => /Start blocks; exactly one/.test(f.message));
      expect(startFindings.length).toBe(e.startCount === 1 ? 0 : 1);
      const unreachable = findings.filter((f) => /cannot be reached from Start/.test(f.message)).map((f) => f.blockId);
      expect(unreachable.sort()).toEqual([...e.unreachable].sort());
      const pathBlocks = new Set(findings.filter((f) => !/Start blocks; exactly one|cannot be reached/.test(f.message)).map((f) => f.blockId));
      expect([...pathBlocks].sort()).toEqual([...new Set([...e.noStop, ...e.brokenPath])].sort());
      const clean = e.startCount === 1 && e.unreachable.length === 0 && e.noStop.length === 0 && e.brokenPath.length === 0;
      expect(findings.length === 0).toBe(clean);
    }), { numRuns: 400 });
  });
});
