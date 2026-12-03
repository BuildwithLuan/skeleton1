import { describe, it, expect } from "vitest";
import { parse, print, and, or, not, isState, compare, contains } from "../../core/expr/index.js";
import { num, str, date, bool } from "../../core/model/index.js";

const ok = (t) => {
  const r = parse(t);
  expect(r.ok, t).toBe(true);
  return r.expr;
};

describe("parse", () => {
  it("parses is terms", () => {
    expect(ok("a is KNOWN")).toEqual(isState("a", "KNOWN"));
    expect(ok("a is ABSENT")).toEqual(isState("a", "ABSENT"));
    expect(ok("a is UNKNOWN")).toEqual(isState("a", "UNKNOWN"));
  });
  it("parses comparisons with every literal kind", () => {
    expect(ok("n >= 3")).toEqual(compare("n", ">=", num(3)));
    expect(ok("n < -2.5")).toEqual(compare("n", "<", num(-2.5)));
    expect(ok('s == "x\\"y"')).toEqual(compare("s", "==", str('x"y')));
    expect(ok("d != 2025-03-04")).toEqual(compare("d", "!=", date("2025-03-04")));
    expect(ok("b == true")).toEqual(compare("b", "==", bool(true)));
    expect(ok("b == false")).toEqual(compare("b", "==", bool(false)));
    expect(ok('s contains "ab"')).toEqual(contains("s", str("ab")));
  });
  it("parses and/or chains left-nested, not and parentheses", () => {
    const a = isState("a", "KNOWN"), b = isState("b", "KNOWN"), c = isState("c", "KNOWN");
    expect(ok("a is KNOWN and b is KNOWN or c is KNOWN")).toEqual(or(and(a, b), c));
    expect(ok("a is KNOWN and (b is KNOWN or c is KNOWN)")).toEqual(and(a, or(b, c)));
    expect(ok("not a is KNOWN")).toEqual(not(a));
    expect(ok("not (a is KNOWN)")).toEqual(not(a));
  });
  it("accepts ids with dots and dashes", () => {
    expect(ok("x.y-z is KNOWN")).toEqual(isState("x.y-z", "KNOWN"));
  });
  it.each([
    ["", 0],
    ["a is", 4],
    ["a is MAYBE", 5],
    ["a ==", 4],
    ["a == 2025-13-01", 5],
    ['a == "abc', 5],
    ["a is KNOWN and", 14],
    ["a is KNOWN b is KNOWN", 11],
    ["(a is KNOWN", 11],
    ["a is KNOWN)", 10],
    ["a = 3", 2],
    ["and is KNOWN", 0],
    ["a $ 3", 2],
  ])("rejects %j at position %i", (text, position) => {
    const r = parse(text);
    expect(r.ok).toBe(false);
    expect(r.error.position).toBe(position);
    expect(r.expr).toBeUndefined();
  });
  it("round-trips through print", () => {
    for (const t of ['a is KNOWN and (b == 1 or not c contains "z")', "not (a is KNOWN or b is ABSENT)"]) {
      const e = ok(t);
      expect(ok(print(e))).toEqual(e);
    }
  });
});
