// Expression_Printer: total function over the AST emitting grammar-conforming text.
// and/or have no precedence and chains parse left-nested, so only a same-operator
// left child prints flat; every other And/Or/Not child is parenthesized.
// Plain decimal text for a finite number. The grammar has no exponent form, so
// String(n) ("1e+21", "1.5e-7") is expanded in place. String(n) already yields the
// shortest digits that read back as n, and padding them with zeros keeps the same value.
// -0 prints as "-0", which parse() reads back as -0.
function printNumber(n) {
  if (!Number.isFinite(n)) throw new RangeError(`print: ${n} has no Expression text (number literals must be finite)`);
  if (Object.is(n, -0)) return "-0";
  const m = /^(-?)(\d+)(?:\.(\d+))?e([+-]\d+)$/.exec(String(n));
  if (!m) return String(n);
  const [, sign, int, frac = "", exp] = m;
  const digits = int + frac;
  const point = int.length + Number(exp); // position of the decimal point within `digits`
  if (point <= 0) return `${sign}0.${"0".repeat(-point)}${digits}`;
  if (point >= digits.length) return `${sign}${digits}${"0".repeat(point - digits.length)}`;
  return `${sign}${digits.slice(0, point)}.${digits.slice(point)}`;
}

function printLiteral(lit) {
  switch (lit.kind) {
    case "string":
      return `"${String(lit.value).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
    case "boolean":
      return lit.value ? "true" : "false";
    case "number":
      return printNumber(lit.value);
    default: // date (YYYY-MM-DD)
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
