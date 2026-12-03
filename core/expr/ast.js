// Expression AST for the Expression_Grammar. Pure data constructors, no I/O.
// Literals reuse core/model: {kind:"number"|"string"|"date"|"boolean", value}.

export const COMPARE_OPS = Object.freeze(["==", "!=", "<", "<=", ">", ">="]);
export const IS_STATES = Object.freeze(["KNOWN", "ABSENT", "UNKNOWN"]);

/**
 * @typedef {import("../model/index.js").Literal} Literal
 * @typedef {{type:"And", left:Expr, right:Expr}
 *   | {type:"Or", left:Expr, right:Expr}
 *   | {type:"Not", operand:Expr}
 *   | {type:"IsState", factId:string, state:"KNOWN"|"ABSENT"|"UNKNOWN"}
 *   | {type:"Compare", factId:string, op:"=="|"!="|"<"|"<="|">"|">=", literal:Literal}
 *   | {type:"Contains", factId:string, literal:Literal}} Expr
 */

export const and = (left, right) => ({ type: "And", left, right });
export const or = (left, right) => ({ type: "Or", left, right });
export const not = (operand) => ({ type: "Not", operand });
export const isState = (factId, state) => ({ type: "IsState", factId, state });
export const compare = (factId, op, literal) => ({ type: "Compare", factId, op, literal });
export const contains = (factId, literal) => ({ type: "Contains", factId, literal });

/** Fact ids an expression refers to, in first-use order, without duplicates. */
export function factIdsOf(e, acc = []) {
  if (e.type === "And" || e.type === "Or") { factIdsOf(e.left, acc); factIdsOf(e.right, acc); }
  else if (e.type === "Not") factIdsOf(e.operand, acc);
  else if (!acc.includes(e.factId)) acc.push(e.factId);
  return acc;
}
