import { describe, it, expect } from "vitest";
import { and, or, not, isState, compare, contains } from "../../core/expr/ast.js";
import { print } from "../../core/expr/print.js";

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
});
