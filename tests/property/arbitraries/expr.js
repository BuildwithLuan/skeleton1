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

// Number literals cover the full finite double range: any finite double (including -0, subnormals and
// values beyond 1e21), plus integers and short decimals. print() writes plain decimal text for all of them
// (requirements 5.19, 5.20); non-finite numbers have no grammar text and are excluded on purpose.
const arbNumber = fc.oneof(
  fc.double({ noNaN: true, noDefaultInfinity: true }),
  fc.integer({ min: -100000, max: 100000 }),
  fc.tuple(fc.integer({ min: -10000, max: 10000 }), fc.integer({ min: 1, max: 99 })).map(([i, f]) => Number(`${i}.${String(f).padStart(2, "0")}`)),
  fc.constantFrom(-0, 1e21, 1e-7, 5e-324, Number.MAX_VALUE, -Number.MAX_VALUE, Number.MIN_VALUE),
).map(num);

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
// Each generator yields { text, tree }: the tree is what the text must parse to, built alongside the text
// from the grammar (and/or chain left-nested, `not` binds to one unary), not by calling parse().
const mustWs = fc.constantFrom(" ", "  ", "\t", "\n");
const optWs = fc.constantFrom("", "", " ");
const DIGIT_CHARS = [..."0123456789"];
const digits = (min, max) => fc.array(fc.constantFrom(...DIGIT_CHARS), { minLength: min, maxLength: max }).map((d) => d.join(""));
// fast-check keeps arrays short by default, so lengths are drawn explicitly: the long integer parts and the
// fractions with many leading zeros are what make String(n) switch to exponent notation (>= 1e21, < 1e-6).
const longDigits = fc.integer({ min: 1, max: 30 }).chain((n) => digits(n, n));
const zerosThenDigits = fc.tuple(fc.integer({ min: 0, max: 14 }), digits(1, 6)).map(([z, d]) => "0".repeat(z) + d);

// Plain decimal number text as the grammar spells it: -?\d+(\.\d+)?, with leading zeros allowed.
const arbNumberText = fc
  .tuple(
    fc.constantFrom("", "-"),
    fc.oneof(digits(1, 4), longDigits, fc.constantFrom("0", "00", "1" + "0".repeat(21))),
    fc.option(fc.oneof(digits(1, 4), longDigits, zerosThenDigits), { nil: undefined }),
  )
  .map(([sign, int, frac]) => {
    const text = `${sign}${int}${frac === undefined ? "" : "." + frac}`;
    return { text, lit: num(Number(text)) };
  });

const ESCAPES = { '"': '\\"', "\\": "\\\\", "\n": "\\n", "\t": "\\t" };
const arbStringText = fc
  .array(fc.oneof(fc.constantFrom('"', "\\", "\n", "\t", " "), fc.char()), { maxLength: 8 })
  .map((cs) => {
    const raw = cs.join("");
    return { text: `"${[...raw].map((c) => ESCAPES[c] ?? c).join("")}"`, lit: str(raw) };
  });
const arbDateText = arbDate.map((l) => ({ text: l.value, lit: l }));
const arbBoolText = fc.boolean().map((b) => ({ text: String(b), lit: bool(b) }));
const arbLiteralText = fc.oneof(arbNumberText, arbStringText, arbDateText, arbBoolText);

const arbTermText = fc
  .tuple(arbitraryFactId, mustWs, fc.oneof(
    fc.constantFrom(...IS_STATES).map((s) => ({ kind: "is", s })),
    fc.tuple(fc.constantFrom(...COMPARE_OPS), arbLiteralText).map(([op, l]) => ({ kind: "cmp", op, l })),
    arbLiteralText.map((l) => ({ kind: "has", l })),
  ))
  .map(([id, w, t]) => {
    if (t.kind === "is") return { text: `${id}${w}is${w}${t.s}`, tree: isState(id, t.s) };
    if (t.kind === "cmp") return { text: `${id}${w}${t.op}${w}${t.l.text}`, tree: compare(id, t.op, t.l.lit) };
    return { text: `${id}${w}contains${w}${t.l.text}`, tree: contains(id, t.l.lit) };
  });

/** Arbitrary { text, tree }: valid Expression text and the syntax tree the grammar assigns to it. */
export const arbitraryExprTextWithTree = fc.letrec((tie) => ({
  expr: fc
    .tuple(tie("unary"), fc.array(fc.tuple(mustWs, fc.constantFrom("and", "or"), mustWs, tie("unary")), { maxLength: 3 }))
    .map(([first, rest]) => ({
      text: first.text + rest.map(([a, op, b, u]) => `${a}${op}${b}${u.text}`).join(""),
      tree: rest.reduce((left, [, op, , u]) => (op === "and" ? and(left, u.tree) : or(left, u.tree)), first.tree),
    })),
  unary: fc.oneof(
    { depthSize: "small", maxDepth: 3 },
    arbTermText,
    fc.tuple(mustWs, tie("unary")).map(([w, u]) => ({ text: `not${w}${u.text}`, tree: not(u.tree) })),
    fc.tuple(optWs, tie("expr"), optWs).map(([a, e, b]) => ({ text: `(${a}${e.text}${b})`, tree: e.tree })),
  ),
})).expr.map(({ text, tree }) => ({ text: text.trim(), tree }));

/** Arbitrary valid Expression text: chains, redundant parentheses, "not" stacks, varied whitespace. */
export const arbitraryExprText = arbitraryExprTextWithTree.map(({ text }) => text);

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
