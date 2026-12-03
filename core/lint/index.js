import { checkL1 } from "./l1.js";
import { checkL2 } from "./l2.js";
import { checkL3 } from "./l3.js";
import { checkL4 } from "./l4.js";
import { checkL5 } from "./l5.js";

export { checkL1, checkL2, checkL3, checkL4, checkL5 };

/**
 * Lint a schema-valid Flow. Findings are concatenated in rule order L1..L5 and
 * are deterministic for a given Flow.
 * @returns {import("../model/index.js").Finding[]}
 */
export function lint(flow) {
  return [...checkL1(flow), ...checkL2(flow), ...checkL3(flow), ...checkL4(flow), ...checkL5(flow)];
}
