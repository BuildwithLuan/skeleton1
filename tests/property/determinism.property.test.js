// Feature: branchkit, Property 3: Determinism
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { run } from "../../core/engine/index.js";
import { arbitraryCleanFlow, arbitraryFacts, arbitraryContext } from "./arbitraries/flow.js";

const clone = (x) => structuredClone(x);

describe("Property 3: determinism", () => {
  it("running the same flow on the same facts twice gives the same result and trace, and leaves the inputs untouched", () => {
    fc.assert(fc.property(arbitraryCleanFlow, arbitraryFacts, arbitraryContext, (flow, facts, ctx) => {
      const before = clone({ flow, facts, ctx });
      const first = run(clone(flow), clone(facts), clone(ctx));
      const second = run(clone(flow), clone(facts), clone(ctx));
      expect(second).toEqual(first);
      expect(second.trace).toEqual(first.trace);
      expect(JSON.stringify(second)).toBe(JSON.stringify(first));
      // Same objects passed twice: a run must not mutate its inputs, or the second run would differ.
      const a = run(flow, facts, ctx);
      const b = run(flow, facts, ctx);
      expect(b).toEqual(a);
      expect(a).toEqual(first);
      expect({ flow, facts, ctx }).toEqual(before);
    // 100 runs: most generated flows fail the lint-clean filter (unreachable blocks), so each accepted flow is costly to generate.
    }), { numRuns: 100 });
  }, 30000);
});
