// Expression_Printer: total function over the AST emitting grammar-conforming text.
// and/or have no precedence and chains parse left-nested, so only a same-operator
// left child prints flat; every other And/Or/Not child is parenthesized.
function printLiteral(lit) {
  switch (lit.kind) {
    case "string":
      return `"${String(lit.value).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
    case "boolean":
      return lit.value ? "true" : "false";
    default: // number, date (YYYY-MM-DD)
      return String(lit.value);
  }
}

const isBinary = (e) => e.type === "And" || e.type === "Or";

function printChild(child, parentType, isLeft) {
  const text = print(child);
  if (isBinary(child)) return isLeft && child.type === parentType ? text : `(${text})`;
  if (child.type === "Not") return `(${text})`;
  return text;
}

/** @param {import("./ast.js").Expr} expr @returns {string} */
export function print(expr) {
  switch (expr.type) {
    case "And":
    case "Or": {
      const op = expr.type === "And" ? "and" : "or";
      return `${printChild(expr.left, expr.type, true)} ${op} ${printChild(expr.right, expr.type, false)}`;
    }
    case "Not":
      return isBinary(expr.operand) ? `not (${print(expr.operand)})` : `not ${print(expr.operand)}`;
    case "IsState":
      return `${expr.factId} is ${expr.state}`;
    case "Compare":
      return `${expr.factId} ${expr.op} ${printLiteral(expr.literal)}`;
    case "Contains":
      return `${expr.factId} contains ${printLiteral(expr.literal)}`;
    default:
      throw new Error(`print: unknown expression type ${expr && expr.type}`);
  }
}
