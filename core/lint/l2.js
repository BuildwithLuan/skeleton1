import { makeFinding } from "../model/index.js";
import { traversalOrder, reachableFrom } from "./graph.js";

/** L2: no path from an `unknown` exit reaches Stop_Ready. */
export function checkL2(flow) {
  const out = [];
  for (const id of traversalOrder(flow).order) {
    const b = flow.blocks[id];
    if (b.type !== "If" && b.type !== "Conflict_Check") continue;
    const t = b.exits.unknown;
    if (typeof t !== "string" || !Object.hasOwn(flow.blocks, t)) continue;
    for (const r of reachableFrom(flow, t)) {
      if (flow.blocks[r].type === "Stop_Ready") {
        out.push(makeFinding("L2", id, `The "unknown" exit of "${id}" can reach Stop: Ready ("${r}").`,
          `Route the "unknown" exit of "${id}" to a Stop: Request input block instead of toward "${r}".`));
      }
    }
  }
  return out;
}
