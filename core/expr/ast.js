// Expression AST for the Expression_Grammar. Pure data constructors, no I/O.
// Literals reuse core/model: {kind:"number"|"string"|"date"|"boolean", value}.

export const ExprType = Object.freeze({
  And: "And", Or: "Or", Not: "Not", IsState: "IsState", Compare: "Compare", Contains: "Contains",
});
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
