// Expression arbitraries (task 3.4): AST generator, grammar-conforming text generator,
// and a grammar-breaking mutator. Shared by the property tests for Properties 11, 14, 15 and 16.
import fc from "fast-check";
import { and, or, not, isState, compare, contains, COMPARE_OPS, IS_STATES } from "../../../core/expr/index.js";
import { num, str, date, bool } from "../../../core/model/index.js";

const KEYWORDS = new Set(["and", "or", "not", "is", "contains", "true", "false", ...IS_STATES]);

// Fact ids match [A-Za-z_][A-Za-z0-9_.-]* and are not keywords (core/expr/parse.js).
const idStart = fc.constantFrom(..."abcxyzABCXYZ_");
const idPart = fc.constantFrom(..."abcxyzABCXYZ_019.-");
export const arbitraryFactId = fc
  .tuple(idStart, fc.array(idPart, { maxLength: 6 }))
  .map(([h, t]) => h + t.join(""))
  .filter((id) => !KEYWORDS.has(id));

// Number literals: integers and two-decimal numbers of moderate size.
// KNOWN CORE DEFECT (reported, not fixed in this run): print() emits String(value), so a valid number text
// such as `x == 1000000000000000000000` or `x == 0.0000001` is printed as `1e+21` / `1e-7`, which parse() rejects
// ("invalid literal"). Property 14 and 15 tests are therefore not committed yet; see planning/review/g2-bug-report.md.
// Do not widen or narrow this generator to hide or expose the defect without deciding how core/expr/print.js changes.
const arbNumber = fc.oneof(
  fc.integer({ min: -100000, max: 100000 }),
  fc.tuple(fc.integer({ min: -10000, max: 10000 }), fc.integer({ min: 1, max: 99 })).map(([i, f]) => Number(`${i}.${String(f).padStart(2, "0")}`)),
).map((n) => (Object.is(n, -0) ? 0 : n)).map(num);

// Strings include the characters the printer must escape (double quote, backslash) and control characters.
const arbString = fc
  .array(fc.oneof(fc.constantFrom('"', "\\", "\n", "\t", " "), fc.char()), { maxLength: 8 })
  .map((cs) => str(cs.join("")));

// Dates are calendar-valid because the parser rejects impossible dates.
const arbDate = fc
  .tuple(fc.integer({ min: 1000, max: 9999 }), fc.integer({ min: 1, max: 12 }), fc.integer({ min: 1, max: 28 }))
  .map(([y, m, d]) => date(`${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`));

export const arbitraryLiteral = fc.oneof(arbNumber, arbString, arbDate, fc.boolean().map(bool));

const arbTerm = fc.oneof(
  fc.tuple(arbitraryFactId, fc.constantFrom(...IS_STATES)).map(([f, s]) => isState(f, s)),
  fc.tuple(arbitraryFactId, fc.constantFrom(...COMPARE_OPS), arbitraryLiteral).map(([f, op, l]) => compare(f, op, l)),
  fc.tuple(arbitraryFactId, arbitraryLiteral).map(([f, l]) => contains(f, l)),
);

/** Arbitrary Expr syntax tree (any nesting of And, Or, Not over the three term kinds). */
export const arbitraryExpr = fc.letrec((tie) => ({
  e: fc.oneof(
    { depthSize: "small", maxDepth: 4 },
    arbTerm,
    tie("e").map(not),
    fc.tuple(tie("e"), tie("e")).map(([a, b]) => and(a, b)),
    fc.tuple(tie("e"), tie("e")).map(([a, b]) => or(a, b)),
  ),
})).e;

// ---- grammar-conforming text, written independently of print() so text-first tests are not circular.
const mustWs = fc.constantFrom(" ", "  ", "\t", "\n");
const optWs = fc.constantFrom("", "", " ");

const literalText = (l) => {
  switch (l.kind) {
    case "string": return `"${l.value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
    default: return String(l.value); // number, date, boolean
  }
};

const arbTermText = fc
  .tuple(arbitraryFactId, mustWs, fc.oneof(
    fc.tuple(fc.constantFrom(...IS_STATES)).map(([s]) => ({ kind: "is", s })),
    fc.tuple(fc.constantFrom(...COMPARE_OPS), arbitraryLiteral).map(([op, l]) => ({ kind: "cmp", op, l })),
    fc.tuple(arbitraryLiteral).map(([l]) => ({ kind: "has", l })),
  ))
  .map(([id, w, t]) => {
    if (t.kind === "is") return `${id}${w}is${w}${t.s}`;
    if (t.kind === "cmp") return `${id}${w}${t.op}${w}${literalText(t.l)}`;
    return `${id}${w}contains${w}${literalText(t.l)}`;
  });

/** Arbitrary valid Expression text: chains, redundant parentheses, "not" stacks, varied whitespace. */
export const arbitraryExprText = fc.letrec((tie) => ({
  expr: fc
    .tuple(tie("unary"), fc.array(fc.tuple(mustWs, fc.constantFrom("and", "or"), mustWs, tie("unary")), { maxLength: 3 }))
    .map(([first, rest]) => first + rest.map(([a, op, b, u]) => `${a}${op}${b}${u}`).join("")),
  unary: fc.oneof(
    { depthSize: "small", maxDepth: 3 },
    arbTermText,
    fc.tuple(mustWs, tie("unary")).map(([w, u]) => `not${w}${u}`),
    fc.tuple(optWs, tie("expr"), optWs).map(([a, e, b]) => `(${a}${e}${b})`),
  ),
})).expr.map((t) => t.trim());

// ---- grammar-breaking mutator. Each mutation returns { text, position } where position is the
// 0-based index of the first invalid token in the mutated text, known by construction.
const JUNK = ["@", "#", "$", "%", "&", "?", "~", "^"];
const MUTATIONS = [
  { name: "junk character appended", apply: (t, j) => ({ text: `${t} ${j}`, position: t.length + 1 }) },
  { name: "junk character prepended", apply: (t, j) => ({ text: `${j} ${t}`, position: 0 }) },
  { name: "unmatched closing parenthesis", apply: (t) => ({ text: `${t} )`, position: t.length + 1 }) },
  { name: "unclosed opening parenthesis", apply: (t) => { const x = `(${t}`; return { text: x, position: x.length }; } },
  { name: "dangling operator", apply: (t) => { const x = `${t} and`; return { text: x, position: x.length }; } },
  { name: "leading operator", apply: (t) => ({ text: `or ${t}`, position: 0 }) },
];

/** Given valid text, an arbitrary { text, position, name } that does not match the grammar. */
export const arbitraryInvalidText = fc
  .tuple(arbitraryExprText, fc.constantFrom(...MUTATIONS), fc.constantFrom(...JUNK))
  .map(([t, m, j]) => ({ ...m.apply(t, j), name: m.name }));
