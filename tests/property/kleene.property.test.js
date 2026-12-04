// Feature: branchkit, Property 12: Kleene combinators match the three-valued truth table
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { kleeneAnd, kleeneOr, kleeneNot, evaluate, and, or, not, isState, TRITS } from "../../core/expr/index.js";

// Strong Kleene truth tables, written out independently of core/expr/kleene.js.
const AND = { "true,true": "true", "true,false": "false", "true,unknown": "unknown", "false,true": "false", "false,false": "false", "false,unknown": "false", "unknown,true": "unknown", "unknown,false": "false", "unknown,unknown": "unknown" };
const OR = { "true,true": "true", "true,false": "true", "true,unknown": "true", "false,true": "true", "false,false": "false", "false,unknown": "unknown", "unknown,true": "true", "unknown,false": "unknown", "unknown,unknown": "unknown" };
const NOT = { true: "false", false: "true", unknown: "unknown" };

const arbTrit = fc.constantFrom(...TRITS);

// A term whose value is the requested trit, so combinators can be checked through evaluate() as well.
// `is KNOWN` is never unknown, so "unknown" needs a comparison on an UNKNOWN fact.
const FACTS = { t: { tag: "KNOWN", value: { kind: "number", value: 1 }, evidenceRefs: [] }, f: { tag: "ABSENT", evidenceRefs: [] }, u: { tag: "UNKNOWN" } };
const termFor = (trit) => ({ true: isState("t", "KNOWN"), false: isState("f", "KNOWN"), unknown: { type: "Compare", factId: "u", op: "==", literal: { kind: "number", value: 1 } } })[trit];

describe("Property 12: Kleene combinators", () => {
  it("and, or and not match the truth table for all 9 (and 3) inputs", () => {
    expect(TRITS).toHaveLength(3);
    for (const a of TRITS) {
      expect(kleeneNot(a)).toBe(NOT[a]);
      for (const b of TRITS) {
        expect(kleeneAnd(a, b)).toBe(AND[`${a},${b}`]);
        expect(kleeneOr(a, b)).toBe(OR[`${a},${b}`]);
      }
    }
  });

  it("evaluate() on And/Or/Not nodes agrees with the table", () => {
    fc.assert(fc.property(arbTrit, arbTrit, (a, b) => {
      expect(evaluate(and(termFor(a), termFor(b)), FACTS)).toBe(AND[`${a},${b}`]);
      expect(evaluate(or(termFor(a), termFor(b)), FACTS)).toBe(OR[`${a},${b}`]);
      expect(evaluate(not(termFor(a)), FACTS)).toBe(NOT[a]);
    }), { numRuns: 100 });
  });

  it("holds the algebraic laws of strong Kleene logic", () => {
    fc.assert(fc.property(arbTrit, arbTrit, arbTrit, (a, b, c) => {
      expect(kleeneNot(kleeneNot(a))).toBe(a);
      expect(kleeneAnd(a, b)).toBe(kleeneAnd(b, a));
      expect(kleeneOr(a, b)).toBe(kleeneOr(b, a));
      expect(kleeneAnd(kleeneAnd(a, b), c)).toBe(kleeneAnd(a, kleeneAnd(b, c)));
      expect(kleeneOr(kleeneOr(a, b), c)).toBe(kleeneOr(a, kleeneOr(b, c)));
      expect(kleeneNot(kleeneAnd(a, b))).toBe(kleeneOr(kleeneNot(a), kleeneNot(b)));
      expect(kleeneNot(kleeneOr(a, b))).toBe(kleeneAnd(kleeneNot(a), kleeneNot(b)));
    }), { numRuns: 100 });
  });

  it("rejects values that are not trits", () => {
    expect(() => kleeneAnd("maybe", "true")).toThrow(TypeError);
  });
});
