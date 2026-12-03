// Pure description of the seven block kinds. No Blockly import, so Node tests can use it.
// Exit kinds drive color: yes=green, no=red, unknown=grey + ghost icon.

export const GHOST = "\u{1F47B}";

/** Visual kind of each exit name. */
export const EXIT_KIND = Object.freeze({
  next: "next",
  yes: "yes",
  agree: "yes",
  no: "no",
  conflict: "no",
  unknown: "unknown",
});

export const EXIT_COLOR = Object.freeze({
  next: "#ffd27f",
  yes: "#7bd88f",
  no: "#ff8a80",
  unknown: "#cfd8dc",
});

/** Flow block type -> Blockly type, colour and exits. */
export const BLOCK_SPECS = Object.freeze({
  Start: { blockly: "branch_start", label: "Start", colour: "#c25b00", exits: ["next"], prefix: "start" },
  Ask_Fact: { blockly: "branch_ask_fact", label: "Ask fact", colour: "#7b4bb3", exits: ["next"], prefix: "ask" },
  If: { blockly: "branch_if", label: "If", colour: "#3d5a99", exits: ["yes", "no", "unknown"], prefix: "if" },
  Conflict_Check: { blockly: "branch_conflict_check", label: "Conflict check", colour: "#8a3f8a", exits: ["agree", "conflict", "unknown"], prefix: "check" },
  Stop_Request_Input: { blockly: "branch_stop_request_input", label: "Stop: Request input", colour: "#b8860b", exits: [], prefix: "request" },
  Stop_Escalate: { blockly: "branch_stop_escalate", label: "Stop: Escalate", colour: "#b3262e", exits: [], prefix: "escalate" },
  Stop_Ready: { blockly: "branch_stop_ready", label: "Stop: Ready", colour: "#2f7d4f", exits: [], prefix: "ready" },
});

export const FLOW_TYPES = Object.freeze(Object.keys(BLOCK_SPECS));
export const BLOCKLY_TO_FLOW = Object.freeze(Object.fromEntries(Object.entries(BLOCK_SPECS).map(([t, s]) => [s.blockly, t])));
export const exitFieldName = (exit) => `EXIT_${exit}`;
