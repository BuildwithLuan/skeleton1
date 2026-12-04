// Pure helpers for the "New" button. No Blockly import, so they can be tested without a workspace.
export const NEW_FLOW_ID = "my-flow";
export const NEW_FLOW_VERSION = "0.1.0";

/** The smallest valid flow: one Start block with its `next` exit unwired. Each call returns a fresh object. */
export function newFlow() {
  return {
    flowId: NEW_FLOW_ID,
    flowVersion: NEW_FLOW_VERSION,
    start: "start",
    blocks: { start: { type: "Start", exits: { next: null } } },
  };
}

/** True when the flow is a lone Start block whose `next` exit is unwired (nothing to lose on replace). */
export function isEmptyStartFlow(flow) {
  const blocks = flow?.blocks;
  if (!blocks || typeof blocks !== "object") return false;
  const ids = Object.keys(blocks);
  if (ids.length !== 1) return false;
  const b = blocks[ids[0]];
  return b?.type === "Start" && (b.exits?.next ?? null) === null;
}
