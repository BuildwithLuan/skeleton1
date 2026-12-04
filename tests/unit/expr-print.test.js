import { describe, it, expect } from "vitest";
import { and, or, not, isState, compare, contains } from "../../core/expr/ast.js";
import { print } from "../../core/expr/print.js";
import { parse } from "../../core/expr/parse.js";

const a = isState("a", "KNOWN");
const b = compare("b", ">=", { kind: "number", value: 3 });
const c = contains("c", { kind: "string", value: 'x"y\\z' });
const d = compare("d", "==", { kind: "date", value: "2026-01-02" });
const e = compare("e", "!=", { kind: "boolean", value: true });

describe("print", () => {
  it("prints terms", () => {
    expect(print(a)).toBe("a is KNOWN");
    expect(print(b)).toBe("b >= 3");
    expect(print(c)).toBe('c contains "x\\"y\\\\z"');
    expect(print(d)).toBe("d == 2026-01-02");
    expect(print(e)).toBe("e != true");
  });
  it("prints left-nested same-op chains flat", () => {
    expect(print(and(and(a, b), d))).toBe("a is KNOWN and b >= 3 and d == 2026-01-02");
  });
  it("parenthesizes right-nested and mixed children", () => {
    expect(print(and(a, and(b, d)))).toBe("a is KNOWN and (b >= 3 and d == 2026-01-02)");
    expect(print(or(and(a, b), d))).toBe("(a is KNOWN and b >= 3) or d == 2026-01-02");
    expect(print(and(a, or(b, d)))).toBe("a is KNOWN and (b >= 3 or d == 2026-01-02)");
  });
  it("handles not", () => {
    expect(print(not(a))).toBe("not a is KNOWN");
    expect(print(not(and(a, b)))).toBe("not (a is KNOWN and b >= 3)");
    expect(print(and(not(a), b))).toBe("(not a is KNOWN) and b >= 3");
  });

  describe("number literals (requirements 5.19, 5.20)", () => {
    const n = (value) => compare("x", "==", { kind: "number", value });

    it("round-trips the reported reproductions", () => {
      for (const text of ["x == 1000000000000000000000", "x == 0.0000001", "x < 12345678901234567890123"]) {
        const first = parse(text);
        expect(first.ok).toBe(true);
        const printed = print(first.expr);
        const again = parse(printed);
        expect(again.ok, `printed ${printed}`).toBe(true);
        expect(again.expr).toEqual(first.expr);
      }
    });

    it("never prints exponent notation", () => {
      expect(print(n(1e21))).toBe("x == 1000000000000000000000");
      expect(print(n(1e-7))).toBe("x == 0.0000001");
      expect(print(n(1.2345678901234568e22))).toBe("x == 12345678901234568000000");
      expect(print(n(-1.5e-9))).toBe("x == -0.0000000015");
      expect(print(n(-1e300))).toBe(`x == -1${"0".repeat(300)}`);
      expect(print(n(Number.MAX_VALUE))).toMatch(/^x == 17976931348623157\d+$/);
      expect(print(n(5e-324))).toBe(`x == 0.${"0".repeat(323)}5`);
      for (const v of [1e21, 1e-7, 1.5e300, 5e-324, Number.MAX_VALUE, -2.5e-8, 123456789.125]) {
        const text = print(n(v));
        expect(text).not.toMatch(/[eE]/);
        expect(parse(text).expr.literal.value).toBe(v);
      }
    });

    it("keeps ordinary numbers unchanged", () => {
      expect(print(n(0))).toBe("x == 0");
      expect(print(n(3))).toBe("x == 3");
      expect(print(n(-3))).toBe("x == -3");
      expect(print(n(0.5))).toBe("x == 0.5");
      expect(print(n(-123.456))).toBe("x == -123.456");
      expect(print(n(99999999999999999999))).toBe("x == 100000000000000000000");
    });

    it("prints negative zero as -0 and parse reads it back as -0", () => {
      expect(print(n(-0))).toBe("x == -0");
      const r = parse("x == -0");
      expect(Object.is(r.expr.literal.value, -0)).toBe(true);
      expect(Object.is(parse(print(n(-0))).expr.literal.value, -0)).toBe(true);
    });

    it("throws RangeError for numbers the grammar cannot represent", () => {
      for (const v of [NaN, Infinity, -Infinity]) {
        expect(() => print(n(v))).toThrow(RangeError);
        expect(() => print(not(n(v)))).toThrow(RangeError);
      }
    });
  });
});
