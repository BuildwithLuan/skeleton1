import { makeFinding } from "../model/index.js";
import { blockIds, rootOf, reachableFrom, successors, wiredExits, isStop, traversalOrder } from "./graph.js";

/**
 * Cycles by depth-first search with white/grey/black marks. Iterative (explicit stack), so a long chain of blocks
 * cannot overflow the call stack; O(blocks + exits). Starts at the root, then at each block not yet visited in
 * declaration order, so cycles among unreachable blocks are found too. Each back edge (source -> grey block) gives
 * one finding naming the blocks on the cycle, in order. Output order follows the fixed traversal and exit order.
 */
function findCycles(flow) {
  const out = [];
  const colour = Object.create(null); // absent = white, 1 = grey (on the stack), 2 = black (done)
  for (const start of traversalOrder(flow).order) {
    if (colour[start]) continue;
    const path = [start];
    const todo = [[...new Set(successors(flow, start))]]; // successors of each path entry, and the index of the next one to visit
    colour[start] = 1;
    const next = [0];
    while (path.length) {
      const top = path.length - 1;
      const succ = todo[top];
      if (next[top] >= succ.length) { colour[path[top]] = 2; path.pop(); todo.pop(); next.pop(); continue; }
      const t = succ[next[top]++];
      if (colour[t] === 1) {
        const cycle = [...path.slice(path.indexOf(t)), t].map((b) => `"${b}"`).join(" -> ");
        const from = path[top];
        out.push(makeFinding("L5", from, `The exits of "${from}" lead back to "${t}": the blocks form a cycle ${cycle}, so a path can loop without ending in a Stop block.`,
          `Break the cycle: wire one exit of "${from}" to a Stop block (or to a block that is not already on the path).`));
      } else if (!colour[t]) {
        colour[t] = 1; path.push(t); todo.push([...new Set(successors(flow, t))]); next.push(0);
      }
    }
  }
  return out;
}

/** L5: exactly one Start; every block reachable; every path ends in a Stop; no cycles. */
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
  out.push(...findCycles(flow));
  return out;
}
