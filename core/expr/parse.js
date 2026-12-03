// Expression_Parser: text -> Expr syntax tree, or an error with the character
// position (0-based index into the text) of the first invalid token.
//
// Grammar (Requirement 5.6-5.8):
//   expr    := unary (("and" | "or") unary)*
//   unary   := "not" unary | "(" expr ")" | term
//   term    := fact "is" (KNOWN|ABSENT|UNKNOWN)
//            | fact ("=="|"!="|"<"|"<="|">"|">=") literal
//            | fact "contains" literal
//   literal := number | "double-quoted string" | YYYY-MM-DD | true | false
//
// Associativity: `and` and `or` have equal precedence and chain LEFT-nested,
// so `a and b or c` is Or(And(a,b),c) and `a and b and c` is And(And(a,b),c).
// `not` binds to the single following unary (a term, a parenthesized
// expression or another `not`), so `not a is KNOWN and b is KNOWN` is
// And(Not(a),b). A printer must parenthesize right-nested And/Or and
// Not-of-And/Or to round-trip.
// Keywords (and, or, not, is, contains, true, false, KNOWN, ABSENT, UNKNOWN)
// are case-sensitive and cannot be fact ids. Fact ids match
// [A-Za-z_][A-Za-z0-9_.-]*. String escapes: \" \\ \n \t.
import { and, or, not, isState, compare, contains, IS_STATES, COMPARE_OPS } from "./ast.js";
import { num, str, date, bool } from "../model/index.js";

const KEYWORDS = new Set(["and", "or", "not", "is", "contains", "true", "false", ...IS_STATES]);
const ID_START = /[A-Za-z_]/;
const ID_PART = /[A-Za-z0-9_.-]/;
const DIGIT = /[0-9]/;

class ParseError extends Error {
  constructor(position, message) {
    super(message);
    this.position = position;
  }
}

function validDate(s) {
  const y = +s.slice(0, 4), m = +s.slice(5, 7), d = +s.slice(8, 10);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function tokenize(text) {
  const toks = [];
  let i = 0;
  const n = text.length;
  while (i < n) {
    const c = text[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === "(" || c === ")") { toks.push({ t: c, pos: i }); i++; continue; }
    if (c === "=" || c === "!" || c === "<" || c === ">") {
      const two = text.slice(i, i + 2);
      if (two === "==" || two === "!=" || two === "<=" || two === ">=") {
        toks.push({ t: "op", v: two, pos: i }); i += 2; continue;
      }
      if (c === "<" || c === ">") { toks.push({ t: "op", v: c, pos: i }); i++; continue; }
      throw new ParseError(i, `invalid token "${c}"`);
    }
    if (c === '"') {
      let j = i + 1, out = "";
      for (;;) {
        if (j >= n) throw new ParseError(i, "unterminated string");
        const ch = text[j];
        if (ch === '"') break;
        if (ch === "\\") {
          const e = text[j + 1];
          const map = { '"': '"', "\\": "\\", n: "\n", t: "\t" };
          if (e === undefined || !Object.hasOwn(map, e)) throw new ParseError(j, "invalid string escape");
          out += map[e]; j += 2;
        } else { out += ch; j++; }
      }
      toks.push({ t: "lit", v: str(out), pos: i });
      i = j + 1;
      continue;
    }
    if (DIGIT.test(c) || (c === "-" && DIGIT.test(text[i + 1] ?? ""))) {
      const dm = /^\d{4}-\d{2}-\d{2}/.exec(text.slice(i));
      let end, lit;
      if (dm) {
        end = i + 10;
        if (!validDate(dm[0])) throw new ParseError(i, `invalid date "${dm[0]}"`);
        lit = date(dm[0]);
      } else {
        const nm = /^-?\d+(\.\d+)?/.exec(text.slice(i));
        end = i + nm[0].length;
        lit = num(Number(nm[0]));
      }
      if (end < n && ID_PART.test(text[end])) throw new ParseError(i, "invalid literal");
      toks.push({ t: "lit", v: lit, pos: i });
      i = end;
      continue;
    }
    if (ID_START.test(c)) {
      let j = i + 1;
      while (j < n && ID_PART.test(text[j])) j++;
      toks.push({ t: "word", v: text.slice(i, j), pos: i });
      i = j;
      continue;
    }
    throw new ParseError(i, `invalid token "${c}"`);
  }
  return toks;
}

function parseTokens(toks, endPos) {
  let p = 0;
  const peek = () => toks[p];
  const bad = (tok, what) =>
    new ParseError(tok ? tok.pos : endPos, tok ? `unexpected "${tok.v ?? tok.t}", expected ${what}` : `unexpected end of expression, expected ${what}`);
  const isWord = (tok, w) => tok && tok.t === "word" && tok.v === w;

  function literal() {
    const tok = peek();
    if (tok && tok.t === "lit") { p++; return tok.v; }
    if (isWord(tok, "true")) { p++; return bool(true); }
    if (isWord(tok, "false")) { p++; return bool(false); }
    throw bad(tok, "a literal");
  }

  function term() {
    const f = peek();
    if (!f || f.t !== "word" || KEYWORDS.has(f.v)) throw bad(f, "a fact id");
    p++;
    const tok = peek();
    if (isWord(tok, "is")) {
      p++;
      const s = peek();
      if (s && s.t === "word" && IS_STATES.includes(s.v)) { p++; return isState(f.v, s.v); }
      throw bad(s, "KNOWN, ABSENT or UNKNOWN");
    }
    if (isWord(tok, "contains")) { p++; return contains(f.v, literal()); }
    if (tok && tok.t === "op" && COMPARE_OPS.includes(tok.v)) { p++; return compare(f.v, tok.v, literal()); }
    throw bad(tok, "is, contains or a comparison operator");
  }

  function unary() {
    const tok = peek();
    if (isWord(tok, "not")) { p++; return not(unary()); }
    if (tok && tok.t === "(") {
      p++;
      const e = expr();
      const close = peek();
      if (!close || close.t !== ")") throw bad(close, '")"');
      p++;
      return e;
    }
    return term();
  }

  function expr() {
    let left = unary();
    for (;;) {
      const tok = peek();
      if (isWord(tok, "and")) { p++; left = and(left, unary()); }
      else if (isWord(tok, "or")) { p++; left = or(left, unary()); }
      else return left;
    }
  }

  const e = expr();
  if (p < toks.length) throw bad(toks[p], "and, or or end of expression");
  return e;
}

/**
 * @param {string} text
 * @returns {{ok:true, expr:import("./ast.js").Expr}|{ok:false, error:{position:number, message:string}}}
 */
export function parse(text) {
  try {
    if (typeof text !== "string") throw new ParseError(0, "expression must be a string");
    const toks = tokenize(text);
    return { ok: true, expr: parseTokens(toks, text.length) };
  } catch (e) {
    if (e instanceof ParseError) return { ok: false, error: { position: e.position, message: e.message } };
    throw e;
  }
}
