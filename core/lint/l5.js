import { makeFinding } from "../model/index.js";
import { blockIds, rootOf, reachableFrom, successors, wiredExits, isStop } from "./graph.js";

/** L5: exactly one Start; every block reachable; every path ends in a Stop. */
export function checkL5(flow) {
  const out = [];
  const ids = blockIds(flow);
  const starts = ids.filter((id) => flow.blocks[id].type === "Start");
  if (starts.length !== 1) {
    out.push(makeFinding("L5", starts[0] ?? flow.start ?? "", `Flow has ${starts.length} Start blocks; exactly one is required.`,
      starts.length === 0 ? "Add one Start block and set the flow start to it." : "Remove the extra Start blocks."));
  }
  const root = rootOf(flow);
  const reach = root ? reachableFrom(flow, root) : [];
  for (const id of ids) {
    if (!reach.includes(id)) {
      out.push(makeFinding("L5", id, `Block "${id}" cannot be reached from Start.`, `Connect "${id}" to a reachable block or delete it.`));
    }
  }
  // Blocks (reachable) that cannot reach any Stop: fixed point over wired, existing successors.
  const canStop = Object.create(null);
  for (const id of reach) if (isStop(flow.blocks[id])) canStop[id] = true;
  for (let changed = true; changed; ) {
    changed = false;
    for (const id of reach) {
      if (!canStop[id] && successors(flow, id).some((s) => canStop[s])) { canStop[id] = true; changed = true; }
    }
  }
  for (const id of reach) {
    const b = flow.blocks[id];
    if (isStop(b)) continue;
    const dangling = wiredExits(b).filter(([, t]) => !Object.hasOwn(flow.blocks, t));
    for (const [n, t] of dangling) {
      out.push(makeFinding("L5", id, `The "${n}" exit of "${id}" points to "${t}", which does not exist, so the path does not end in a Stop block.`,
        `Point the "${n}" exit of "${id}" to an existing block.`));
    }
    const plain = b.type === "Start" || b.type === "Ask_Fact";
    if (plain && typeof b.exits.next !== "string") {
      out.push(makeFinding("L5", id, `Block "${id}" has no "next" exit, so its path does not end in a Stop block.`, `Wire "next" of "${id}" to the next block.`));
    }
    if (!canStop[id]) {
      out.push(makeFinding("L5", id, `No path from "${id}" ends in a Stop block.`, `Route "${id}" onward to a Stop block.`));
    }
  }
  return out;
}
