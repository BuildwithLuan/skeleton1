// Feature: branchkit, Property 16: Invalid expression text is rejected with position
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { parse } from "../../core/expr/index.js";
import { arbitraryInvalidText } from "./arbitraries/expr.js";

describe("Property 16: invalid text", () => {
  it("is rejected with the position of the first invalid token and no tree", () => {
    fc.assert(fc.property(arbitraryInvalidText, ({ text, position, name }) => {
      const r = parse(text);
      expect(r.ok, `${name}: accepted ${JSON.stringify(text)}`).toBe(false);
      expect(r.expr).toBeUndefined();
      expect(r.error.position, `${name}: ${JSON.stringify(text)}`).toBe(position);
      expect(typeof r.error.message).toBe("string");
    }), { numRuns: 500 });
  });
});
