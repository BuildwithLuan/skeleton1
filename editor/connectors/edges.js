// Pure connector model (no Blockly import): which exit points at which block,
// and which of those edges a Test_Run actually took.
import { BLOCK_SPECS, EXIT_KIND } from "../blocks/specs.js";

/**
 * Flow-level edge list (reads Flow JSON). overlay.js draws from live Blockly blocks and block
 * positions instead, so it cannot share this function; this one pins the exit/colour model in tests.
 * @returns {{from:string, exit:string, kind:string, to:string}[]} wired exits of a Flow, in declaration order */
export function edgesOf(flow) {
  const out = [];
  for (const [from, b] of Object.entries(flow.blocks ?? {})) {
    for (const exit of BLOCK_SPECS[b.type]?.exits ?? []) {
      const to = b.exits?.[exit];
      if (typeof to === "string" && to !== "" && flow.blocks[to]) out.push({ from, exit, kind: EXIT_KIND[exit], to });
    }
  }
  return out;
}

export const edgeKey = (from, exit) => `${from}|${exit}`;

/** Edge keys for every non-stop Trace entry (the exit that was taken). */
export function takenEdgeKeys(trace) {
  return trace.filter((t) => t.exit && t.exit !== "stop").map((t) => edgeKey(t.blockId, t.exit));
}
