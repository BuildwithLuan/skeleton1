// Feature: branchkit, Property 11: UNKNOWN facts make comparison/contains terms unknown, never state-check terms
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { evaluate, compare, contains, isState, COMPARE_OPS, IS_STATES } from "../../core/expr/index.js";
import { arbitraryFactId, arbitraryLiteral } from "./arbitraries/expr.js";

// Facts other than `id` are arbitrary; `id` itself is UNKNOWN (explicitly, or missing from the map).
const arbOtherFacts = fc.dictionary(arbitraryFactId, fc.oneof(
  fc.constant({ tag: "UNKNOWN" }),
  fc.constant({ tag: "ABSENT", evidenceRefs: [] }),
  fc.constant({ tag: "KNOWN", value: { kind: "number", value: 1 }, evidenceRefs: [] }),
));
const arbUnknownFacts = fc.tuple(arbitraryFactId, arbOtherFacts, fc.boolean()).map(([id, others, explicit]) => {
  const facts = { ...others };
  if (explicit) facts[id] = { tag: "UNKNOWN" }; else delete facts[id];
  return { id, facts };
});

describe("Property 11: UNKNOWN facts", () => {
  it("Compare and Contains terms on an UNKNOWN fact are unknown", () => {
    fc.assert(fc.property(arbUnknownFacts, fc.constantFrom(...COMPARE_OPS), arbitraryLiteral, ({ id, facts }, op, lit) => {
      expect(evaluate(compare(id, op, lit), facts)).toBe("unknown");
      expect(evaluate(contains(id, lit), facts)).toBe("unknown");
    }), { numRuns: 300 });
  });

  it("state-check terms are never unknown, whatever the fact is", () => {
    const arbFact = fc.oneof(
      fc.constant({ tag: "UNKNOWN" }),
      fc.constant({ tag: "ABSENT", evidenceRefs: [] }),
      arbitraryLiteral.map((value) => ({ tag: "KNOWN", value, evidenceRefs: [] })),
    );
    fc.assert(fc.property(arbitraryFactId, fc.option(arbFact, { nil: undefined }), fc.constantFrom(...IS_STATES), (id, fact, state) => {
      const facts = fact === undefined ? {} : { [id]: fact };
      const r = evaluate(isState(id, state), facts);
      expect(["true", "false"]).toContain(r);
      expect(r).toBe((fact?.tag ?? "UNKNOWN") === state ? "true" : "false");
    }), { numRuns: 300 });
  });
});
