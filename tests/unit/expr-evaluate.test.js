import { describe, it, expect } from "vitest";
import { known, absent, unknown, num, str, date, bool } from "../../core/model/index.js";
import {
  and, or, not, isState, compare, contains, evaluate,
  kleeneAnd, kleeneOr, kleeneNot, TRITS,
} from "../../core/expr/index.js";

describe("Kleene tables", () => {
  it("and", () => {
    const exp = {
      true: { true: "true", false: "false", unknown: "unknown" },
      false: { true: "false", false: "false", unknown: "false" },
      unknown: { true: "unknown", false: "false", unknown: "unknown" },
    };
    for (const a of TRITS) for (const b of TRITS) expect(kleeneAnd(a, b)).toBe(exp[a][b]);
  });
  it("or", () => {
    const exp = {
      true: { true: "true", false: "true", unknown: "true" },
      false: { true: "true", false: "false", unknown: "unknown" },
      unknown: { true: "true", false: "unknown", unknown: "unknown" },
    };
    for (const a of TRITS) for (const b of TRITS) expect(kleeneOr(a, b)).toBe(exp[a][b]);
  });
  it("not", () => {
    expect(kleeneNot("true")).toBe("false");
    expect(kleeneNot("false")).toBe("true");
    expect(kleeneNot("unknown")).toBe("unknown");
  });
  it("rejects invalid trits", () => {
    expect(() => kleeneAnd("maybe", "true")).toThrow(TypeError);
  });
});

describe("evaluate", () => {
  const facts = {
    n: known(num(5)), s: known(str("peanut butter")), d: known(date("2024-03-01")),
    b: known(bool(true)), a: absent(), u: unknown(),
  };

  it("is-state terms never give unknown", () => {
    for (const id of ["n", "a", "u", "missing"]) {
      for (const st of ["KNOWN", "ABSENT", "UNKNOWN"]) {
        expect(evaluate(isState(id, st), facts)).not.toBe("unknown");
      }
    }
    expect(evaluate(isState("n", "KNOWN"), facts)).toBe("true");
    expect(evaluate(isState("a", "ABSENT"), facts)).toBe("true");
    expect(evaluate(isState("u", "UNKNOWN"), facts)).toBe("true");
    expect(evaluate(isState("u", "KNOWN"), facts)).toBe("false");
    expect(evaluate(isState("missing", "UNKNOWN"), facts)).toBe("true");
  });

  it("compare/contains on UNKNOWN fact give unknown", () => {
    for (const op of ["==", "!=", "<", "<=", ">", ">="]) {
      expect(evaluate(compare("u", op, num(1)), facts)).toBe("unknown");
    }
    expect(evaluate(contains("u", str("x")), facts)).toBe("unknown");
  });

  it("compares numbers, dates, strings, booleans", () => {
    expect(evaluate(compare("n", ">", num(3)), facts)).toBe("true");
    expect(evaluate(compare("n", "<=", num(4)), facts)).toBe("false");
    expect(evaluate(compare("n", "==", num(5)), facts)).toBe("true");
    expect(evaluate(compare("d", "<", date("2024-12-01")), facts)).toBe("true");
    expect(evaluate(compare("d", ">=", date("2024-03-01")), facts)).toBe("true");
    expect(evaluate(compare("s", "!=", str("x")), facts)).toBe("true");
    expect(evaluate(compare("b", "==", bool(true)), facts)).toBe("true");
  });

  it("contains is substring match on strings", () => {
    expect(evaluate(contains("s", str("nut")), facts)).toBe("true");
    expect(evaluate(contains("s", str("egg")), facts)).toBe("false");
  });

  it("ABSENT fact: != true, everything else false", () => {
    expect(evaluate(compare("a", "==", num(1)), facts)).toBe("false");
    expect(evaluate(compare("a", "!=", num(1)), facts)).toBe("true");
    expect(evaluate(compare("a", "<", num(1)), facts)).toBe("false");
    expect(evaluate(contains("a", str("x")), facts)).toBe("false");
  });

  it("type mismatch behaves like ABSENT; ordering on string/boolean is false", () => {
    expect(evaluate(compare("n", "==", str("5")), facts)).toBe("false");
    expect(evaluate(compare("n", "!=", str("5")), facts)).toBe("true");
    expect(evaluate(compare("n", "<", str("9")), facts)).toBe("false");
    expect(evaluate(compare("s", "<", str("z")), facts)).toBe("false");
    expect(evaluate(compare("b", ">=", bool(false)), facts)).toBe("false");
    expect(evaluate(contains("n", str("5")), facts)).toBe("false");
    expect(evaluate(contains("s", num(1)), facts)).toBe("false");
  });

  it("combines with Kleene logic", () => {
    const U = compare("u", "==", num(1));
    const T = isState("n", "KNOWN");
    const F = isState("n", "ABSENT");
    expect(evaluate(and(U, T), facts)).toBe("unknown");
    expect(evaluate(and(U, F), facts)).toBe("false");
    expect(evaluate(or(U, T), facts)).toBe("true");
    expect(evaluate(or(U, F), facts)).toBe("unknown");
    expect(evaluate(not(U), facts)).toBe("unknown");
    expect(evaluate(not(T), facts)).toBe("false");
  });

  it("throws on unknown node type", () => {
    expect(() => evaluate({ type: "Bogus" }, facts)).toThrow(TypeError);
  });
});
