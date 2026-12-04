// Feature: branchkit, Property 15: Expression round-trip (text-first)
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { parse, print } from "../../core/expr/index.js";
import { arbitraryExprTextWithTree } from "./arbitraries/expr.js";

describe("Property 15: text-first round-trip", () => {
  it("parse(text) is the tree the text was generated from, and print then parse returns it again", () => {
    fc.assert(fc.property(arbitraryExprTextWithTree, ({ text, tree }) => {
      const first = parse(text);
      expect(first.ok, `did not parse: ${JSON.stringify(text)}`).toBe(true);
      // Compared with the generating tree, so a parser that misreads a token (for example "<=" as "<")
      // fails here even though parse-print-parse would still agree with itself.
      expect(first.expr).toEqual(tree);
      const printed = print(first.expr);
      const second = parse(printed);
      expect(second.ok, `printed text did not parse: ${printed}`).toBe(true);
      expect(second.expr).toEqual(first.expr);
      expect(print(second.expr)).toBe(printed);
    }), { numRuns: 500 });
  });
});
