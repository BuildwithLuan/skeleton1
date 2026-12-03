// Table-driven Kleene strong three-valued logic. Independent of the AST.
// Trit values: "true" | "false" | "unknown".

export const T = "true";
export const F = "false";
export const U = "unknown";
export const TRITS = Object.freeze([T, F, U]);

const AND_TABLE = Object.freeze({
  true: Object.freeze({ true: T, false: F, unknown: U }),
  false: Object.freeze({ true: F, false: F, unknown: F }),
  unknown: Object.freeze({ true: U, false: F, unknown: U }),
});
const OR_TABLE = Object.freeze({
  true: Object.freeze({ true: T, false: T, unknown: T }),
  false: Object.freeze({ true: T, false: F, unknown: U }),
  unknown: Object.freeze({ true: T, false: U, unknown: U }),
});
const NOT_TABLE = Object.freeze({ true: F, false: T, unknown: U });

const check = (v) => {
  if (!TRITS.includes(v)) throw new TypeError(`Invalid Trit: ${String(v)}`);
  return v;
};

export const kleeneAnd = (a, b) => AND_TABLE[check(a)][check(b)];
export const kleeneOr = (a, b) => OR_TABLE[check(a)][check(b)];
export const kleeneNot = (a) => NOT_TABLE[check(a)];

export const toTrit = (bool) => (bool ? T : F);
