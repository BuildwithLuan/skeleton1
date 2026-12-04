// Feature: branchkit, Property 19: Lint rule L3 - undeclared facts
// Expected values come from the property statement, not from lint code.
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { checkL3 } from "../../core/lint/index.js";
import { print, factIdsOf, parse } from "../../core/expr/index.js";
import { arbitraryExpr } from "./arbitraries/expr.js";

describe("Property 19: L3 undeclared facts", () => {
  const arbSpec = fc.tuple(
    fc.array(arbitraryExpr, { minLength: 1, maxLength: 4 }),
    fc.array(fc.boolean(), { minLength: 40, maxLength: 40 }), // which of the used ids get declared
    fc.array(fc.tuple(fc.constantFrom("x", "y"), fc.constantFrom("a", "b"), fc.boolean()), { maxLength: 3 }), // conflict checks
  );
  it("reports an L3 finding for each (block, fact) pair whose fact no Ask_Fact declares, and none for declared facts", () => {
    fc.assert(fc.property(arbSpec, ([exprs, flags, conflicts]) => {
      const blocks = {};
      const used = [...new Set([...exprs.flatMap((e) => factIdsOf(e)), ...conflicts.map(([f, s]) => `${f}@${s}`)])];
      const declared = new Set(used.filter((_, i) => flags[i % flags.length]));
      declared.add("unrelated");
      [...declared].forEach((id, i) => { blocks[`a${i}`] = { type: "Ask_Fact", id, prompt: "?", required: false, absentAllowed: false, exits: { next: "end" } }; });
      const expected = [];
      exprs.forEach((e, i) => {
        blocks[`i${i}`] = { type: "If", expression: print(e), exits: { yes: "end", no: "end", unknown: "end" } };
        for (const f of new Set(factIdsOf(parse(print(e)).expr))) if (!declared.has(f)) expected.push(`i${i}:${f}`);
      });
      conflicts.forEach(([f, s], i) => {
        blocks[`c${i}`] = { type: "Conflict_Check", factId: f, sources: [s], exits: { agree: "end", conflict: "end", unknown: "end" } };
        if (!declared.has(`${f}@${s}`)) expected.push(`c${i}:${f}@${s}`);
      });
      blocks.end = { type: "Stop_Request_Input", missing: [] };
      blocks.s = { type: "Start", exits: { next: "end" } };
      const findings = checkL3({ flowId: "f", flowVersion: "1", start: "s", blocks });
      expect(findings.every((f) => f.ruleId === "L3" && f.suggestedFix)).toBe(true);
      const got = findings.map((f) => `${f.blockId}:${/fact "([^"]*)"/.exec(f.message)[1]}`);
      expect(got.sort()).toEqual([...new Set(expected)].sort());
    }), { numRuns: 300 });
  });
});
