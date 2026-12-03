// Graph helpers for Lint. All iteration is over arrays in a fixed order
// (declaration order of flow.blocks, exit order below); no Set/Map iteration
// order is relied on for output.
export const EXIT_ORDER = Object.freeze({
  Start: ["next"],
  Ask_Fact: ["next"],
  If: ["yes", "no", "unknown"],
  Conflict_Check: ["agree", "conflict", "unknown"],
});
export const isStop = (b) => b.type === "Stop_Request_Input" || b.type === "Stop_Escalate" || b.type === "Stop_Ready";
export const blockIds = (flow) => Object.keys(flow.blocks);

/** Root of traversal: flow.start if it names a Start block, else the first Start block, else null. */
export function rootOf(flow) {
  const s = flow.blocks[flow.start];
  if (s && s.type === "Start") return flow.start;
  return blockIds(flow).find((id) => flow.blocks[id].type === "Start") ?? null;
}

/** Wired exits of a block as [exitName, targetId] in fixed order (target may not exist). */
export function wiredExits(block) {
  return (EXIT_ORDER[block.type] ?? []).filter((n) => typeof block.exits[n] === "string").map((n) => [n, block.exits[n]]);
}

/** Successor ids that exist, in fixed order. */
export function successors(flow, id) {
  return wiredExits(flow.blocks[id]).map(([, t]) => t).filter((t) => Object.hasOwn(flow.blocks, t));
}

/** Depth-first preorder of ids reachable from `from` (inclusive). */
export function reachableFrom(flow, from) {
  const seen = [];
  const mark = Object.create(null);
  const stack = [from];
  while (stack.length) {
    const id = stack.pop();
    if (mark[id] || !Object.hasOwn(flow.blocks, id)) continue;
    mark[id] = true;
    seen.push(id);
    const succ = successors(flow, id);
    for (let i = succ.length - 1; i >= 0; i--) stack.push(succ[i]);
  }
  return seen;
}

/** Traversal order from the root, then unreachable blocks in declaration order. */
export function traversalOrder(flow) {
  const root = rootOf(flow);
  const reach = root ? reachableFrom(flow, root) : [];
  const rest = blockIds(flow).filter((id) => !reach.includes(id));
  return { root, reachable: reach, order: [...reach, ...rest] };
}
