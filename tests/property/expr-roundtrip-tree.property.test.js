// Feature: branchkit, Property 14: Expression round-trip (tree-first)
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { parse, print } from "../../core/expr/index.js";
import { arbitraryExpr } from "./arbitraries/expr.js";

describe("Property 14: tree-first round-trip", () => {
  it("parse(print(tree)) is the same tree", () => {
    fc.assert(fc.property(arbitraryExpr, (tree) => {
      const text = print(tree);
      const r = parse(text);
      expect(r.ok, `did not parse: ${text}`).toBe(true);
      expect(r.expr).toEqual(tree);
    }), { numRuns: 500 });
  });
});
