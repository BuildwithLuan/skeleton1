import { makeFinding } from "../model/index.js";
import { traversalOrder, EXIT_ORDER } from "./graph.js";

/** L1: every If / Conflict_Check has all three exits wired. */
export function checkL1(flow) {
  const out = [];
  for (const id of traversalOrder(flow).order) {
    const b = flow.blocks[id];
    if (b.type !== "If" && b.type !== "Conflict_Check") continue;
    for (const name of EXIT_ORDER[b.type]) {
      if (typeof b.exits[name] !== "string") {
        out.push(makeFinding("L1", id, `${b.type} block "${id}" has an unwired "${name}" exit.`,
          name === "unknown"
            ? `Wire the "unknown" exit of "${id}" to a Stop: Request input block naming the missing facts.`
            : `Wire the "${name}" exit of "${id}" to the next block or a Stop block.`));
      }
    }
  }
  return out;
}
