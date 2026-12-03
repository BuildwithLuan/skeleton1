import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { checkL2 } from "../../core/lint/index.js";

// Random acyclic flows: decision blocks d0..d(n-1) route each exit to a later decision or a stop.
const arbFlow = fc.integer({ min: 1, max: 6 }).chain((n) =>
  fc.record({
    n: fc.constant(n),
    kinds: fc.array(fc.boolean(), { minLength: n, maxLength: n }),
    targets: fc.array(fc.array(fc.nat(100), { minLength: 3, maxLength: 3 }), { minLength: n, maxLength: n }),
  }),
);

function build({ n, kinds, targets }) {
  const blocks = {
    s: { type: "Start", exits: { next: "d0" } },
    req: { type: "Stop_Request_Input", missing: [] },
    esc: { type: "Stop_Escalate", handoffTarget: "human reviewer" },
    ready: { type: "Stop_Ready" },
  };
  for (let i = 0; i < n; i++) {
    const options = [...Array.from({ length: n - i - 1 }, (_, k) => `d${i + 1 + k}`), "req", "esc", "ready"];
    const pick = (j) => options[targets[i][j] % options.length];
    blocks[`d${i}`] = kinds[i]
      ? { type: "If", expression: "x is KNOWN", exits: { yes: pick(0), no: pick(1), unknown: pick(2) } }
      : { type: "Conflict_Check", factId: "x", sources: ["a"], exits: { agree: pick(0), conflict: pick(1), unknown: pick(2) } };
  }
  return { flowId: "g", flowVersion: "1", start: "s", blocks };
}

function reachesReady(flow, id, memo = {}) {
  if (id in memo) return memo[id];
  const b = flow.blocks[id];
  if (b.type === "Stop_Ready") return (memo[id] = true);
  if (!b.exits) return (memo[id] = false);
  return (memo[id] = Object.values(b.exits).some((t) => reachesReady(flow, t, memo)));
}

describe("L2 leaking unknown paths", () => {
  // Feature: branchkit, Property 18: Lint rule L2 - leaking unknown paths
  it("reports exactly the blocks whose unknown exit can reach Stop_Ready", () => {
    fc.assert(
      fc.property(arbFlow, (spec) => {
        const flow = build(spec);
        const expected = Object.keys(flow.blocks).filter(
          (id) => flow.blocks[id].exits?.unknown !== undefined && reachesReady(flow, flow.blocks[id].exits.unknown),
        );
        const findings = checkL2(flow);
        expect(findings.every((f) => f.ruleId === "L2" && f.message && f.suggestedFix)).toBe(true);
        expect(findings.map((f) => f.blockId).sort()).toEqual([...expected].sort());
      }),
      { numRuns: 300 },
    );
  });
});
