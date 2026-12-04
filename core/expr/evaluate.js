// Three-valued evaluator for Expr over a FactMap (Record<FactId, Fact>).
//
// Semantics:
//  - IsState terms are always "true"/"false". A fact missing from the map counts as UNKNOWN.
//  - Compare/Contains on an UNKNOWN (or missing) fact -> "unknown" (Req 5.9).
//  - Compare/Contains on an ABSENT fact has no value to compare: ==, <, <=, >, >=, contains
//    -> "false"; != -> "true" (so that `not (x == v)` agrees with `x != v`).
//  - Type mismatch (fact literal kind differs from expression literal kind): same as ABSENT.
//  - Ordering (<, <=, >, >=) is defined for number and date (ISO YYYY-MM-DD, lexicographic) only;
//    on string/boolean it is "false". `contains` is substring match on string facts with a
//    string literal only; any other kind combination is "false".
import { kleeneAnd, kleeneOr, kleeneNot, toTrit, U } from "./kleene.js";

// A fact is read only when it is an own key of the map, so identifiers such as `constructor` or `__proto__`
// are ordinary names and a plain object may be passed as the fact map (Requirement 1.9).
const factOf = (facts, id) => (facts != null && Object.hasOwn(facts, id) ? facts[id] : undefined);

const NO_VALUE_RESULT = (op) => toTrit(op === "!=");

function compareValues(op, a, b) {
  switch (op) {
    case "==": return a === b;
    case "!=": return a !== b;
    case "<": return a < b;
    case "<=": return a <= b;
    case ">": return a > b;
    case ">=": return a >= b;
    default: throw new TypeError(`Unknown comparison operator: ${String(op)}`);
  }
}

/** @returns {"true"|"false"|"unknown"} */
export function evaluate(expr, facts) {
  switch (expr.type) {
    case "And": return kleeneAnd(evaluate(expr.left, facts), evaluate(expr.right, facts));
    case "Or": return kleeneOr(evaluate(expr.left, facts), evaluate(expr.right, facts));
    case "Not": return kleeneNot(evaluate(expr.operand, facts));
    case "IsState": {
      const tag = factOf(facts, expr.factId)?.tag ?? "UNKNOWN";
      return toTrit(tag === expr.state);
    }
    case "Compare": {
      const fact = factOf(facts, expr.factId);
      if (!fact || fact.tag === "UNKNOWN") return U;
      if (fact.tag === "ABSENT") return NO_VALUE_RESULT(expr.op);
      const { kind, value } = fact.value;
      if (kind !== expr.literal.kind) return NO_VALUE_RESULT(expr.op);
      const ordered = expr.op !== "==" && expr.op !== "!=";
      if (ordered && kind !== "number" && kind !== "date") return "false";
      return toTrit(compareValues(expr.op, value, expr.literal.value));
    }
    case "Contains": {
      const fact = factOf(facts, expr.factId);
      if (!fact || fact.tag === "UNKNOWN") return U;
      if (fact.tag === "ABSENT") return "false";
      const { kind, value } = fact.value;
      if (kind !== "string" || expr.literal.kind !== "string") return "false";
      return toTrit(value.includes(expr.literal.value));
    }
    default:
      throw new TypeError(`Unknown expression node type: ${String(expr?.type)}`);
  }
}
