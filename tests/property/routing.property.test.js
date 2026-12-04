// Feature: branchkit, Property 13: If and Conflict_Check exit routing
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { run } from "../../core/engine/index.js";
import { parse, print, evaluate, factIdsOf } from "../../core/expr/index.js";
import { arbitraryExpr } from "./arbitraries/expr.js";
import { arbitraryFact } from "./arbitraries/flow.js";

const ctx = { packId: "p", packVersion: "1", inputRevision: 0 };
const stop = () => ({ type: "Stop_Request_Input", missing: [] });

describe("Property 13: If and Conflict_Check routing", () => {
  it("an If block takes the unknown exit if and only if its expression evaluates to unknown", () => {
    // Facts are assigned to the ids the expression mentions; some ids get no fact at all.
    const arbCase = arbitraryExpr.chain((expr) =>
      fc.array(fc.option(arbitraryFact, { nil: undefined }), { minLength: 12, maxLength: 12 }).map((slots) => {
        const facts = {};
        factIdsOf(expr).forEach((id, i) => { if (slots[i % slots.length] !== undefined) facts[id] = slots[i % slots.length]; });
        return { expr, facts };
      }));
    fc.assert(fc.property(arbCase, ({ expr, facts }) => {
      const flow = {
        flowId: "r", flowVersion: "1", start: "s",
        blocks: {
          s: { type: "Start", exits: { next: "c" } },
          c: { type: "If", expression: print(expr), exits: { yes: "y", no: "n", unknown: "u" } },
          y: stop(), n: stop(), u: stop(),
        },
      };
      const trit = evaluate(parse(print(expr)).expr, facts);
      const taken = run(flow, facts, ctx).trace.find((t) => t.blockId === "c").exit;
      expect(taken).toBe({ true: "yes", false: "no", unknown: "unknown" }[trit]);
      expect(taken === "unknown").toBe(trit === "unknown");
    }), { numRuns: 300 });
  });

  it("a Conflict_Check takes unknown if any source value is not KNOWN, conflict if the KNOWN values differ, agree if they are equal", () => {
    const arbSource = fc.option(arbitraryFact, { nil: undefined });
    fc.assert(fc.property(fc.array(arbSource, { minLength: 1, maxLength: 4 }), (values) => {
      const sources = values.map((_, i) => `s${i}`);
      const facts = {};
      values.forEach((v, i) => { if (v !== undefined) facts[`x@s${i}`] = v; });
      const flow = {
        flowId: "r", flowVersion: "1", start: "s",
        blocks: {
          s: { type: "Start", exits: { next: "c" } },
          c: { type: "Conflict_Check", factId: "x", sources, exits: { agree: "a", conflict: "k", unknown: "u" } },
          a: stop(), k: stop(), u: stop(),
        },
      };
      const anyNotKnown = values.some((v) => v === undefined || v.tag !== "KNOWN");
      const known = values.filter((v) => v !== undefined && v.tag === "KNOWN").map((v) => `${v.value.kind}:${v.value.value}`);
      const expected = anyNotKnown ? "unknown" : new Set(known).size > 1 ? "conflict" : "agree";
      expect(run(flow, facts, ctx).trace.find((t) => t.blockId === "c").exit).toBe(expected);
    }), { numRuns: 300 });
  });
});
