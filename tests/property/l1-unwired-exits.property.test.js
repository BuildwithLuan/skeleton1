// Feature: branchkit, Property 17: Lint rule L1 - unwired exits
// Expected values come from the property statement, not from lint code.
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { checkL1 } from "../../core/lint/index.js";

const EXITS = { Start: ["next"], Ask_Fact: ["next"], If: ["yes", "no", "unknown"], Conflict_Check: ["agree", "conflict", "unknown"] };

describe("Property 17: L1 unwired exits", () => {
  // Each decision block gets, per exit, either a target or nothing (missing, null or empty string are all "not wired").
  const arbWiring = fc.array(
    fc.record({
      kind: fc.boolean(),
      exits: fc.array(fc.constantFrom("wired", "missing", "null", "number"), { minLength: 3, maxLength: 3 }),
    }),
    { minLength: 1, maxLength: 8 },
  );
  it("reports one L1 finding per unwired exit of each If / Conflict_Check block, and none for fully wired blocks", () => {
    fc.assert(fc.property(arbWiring, (spec) => {
      const blocks = { end: { type: "Stop_Request_Input", missing: [] } };
      const expected = [];
      spec.forEach(({ kind, exits }, i) => {
        const type = kind ? "If" : "Conflict_Check";
        const e = {};
        EXITS[type].forEach((name, j) => {
          if (exits[j] === "wired") e[name] = "end";
          else if (exits[j] === "null") e[name] = null;
          else if (exits[j] === "number") e[name] = 7;
          else { /* key absent */ }
          if (exits[j] !== "wired") expected.push(`d${i}:${name}`);
        });
        blocks[`d${i}`] = kind ? { type, expression: "x is KNOWN", exits: e } : { type, factId: "x", sources: ["a"], exits: e };
      });
      blocks.s = { type: "Start", exits: { next: "d0" } };
      const findings = checkL1({ flowId: "f", flowVersion: "1", start: "s", blocks });
      expect(findings.every((f) => f.ruleId === "L1" && f.suggestedFix)).toBe(true);
      const got = findings.map((f) => `${f.blockId}:${/unwired "([a-z]+)" exit/.exec(f.message)[1]}`);
      expect(got.sort()).toEqual(expected.sort());
    }), { numRuns: 300 });
  });
});
