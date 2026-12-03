// Blockly block definitions. Each block type declares its full set of exits as
// rows, so a block cannot be assembled with fewer than three exits.
// Graph model: blocks are free-standing; each exit row holds a dropdown naming
// the target block id (or "unwired"). This supports shared targets (a DAG),
// which nested statement inputs cannot express.
import * as Blockly from "blockly";
import { BLOCK_SPECS, BLOCKLY_TO_FLOW, EXIT_KIND, GHOST, exitFieldName } from "./specs.js";
import { approveExpression } from "./approve.js";

const UNWIRED = "";
let loading = false;
/** Disable duplicate-id checks while a whole flow is being loaded. */
export const setLoading = (v) => { loading = v; };

export const flowBlocks = (ws) => ws.getAllBlocks(false).filter((b) => BLOCKLY_TO_FLOW[b.type]);
export const idOf = (b) => b.getFieldValue("BLOCK_ID");

function uniqueId(ws, prefix) {
  const taken = new Set(ws ? flowBlocks(ws).map(idOf) : []);
  let n = 1;
  while (taken.has(`${prefix}${n}`)) n += 1;
  return `${prefix}${n}`;
}

function exitOptions() {
  const src = this.getSourceBlock();
  const ws = src?.workspace;
  const options = [["\u2014 unwired \u2014", UNWIRED]];
  const seen = new Set();
  if (ws) {
    for (const b of flowBlocks(ws)) {
      const id = idOf(b);
      if (b !== src && id && !seen.has(id)) { seen.add(id); options.push([id, id]); }
    }
  }
  const cur = this.getValue();
  if (cur && !seen.has(cur)) options.push([`(missing: ${cur})`, cur]);
  return options;
}

/** Dropdown whose options always reflect the current workspace (no cache). */
class ExitDropdown extends Blockly.FieldDropdown {
  getOptions() { return super.getOptions(false); }
}

function idField(type) {
  const field = new Blockly.FieldTextInput(uniqueId(null, BLOCK_SPECS[type].prefix), function (value) {
    const v = String(value ?? "").trim();
    if (v === "") return null;
    if (!loading) {
      const ws = this.getSourceBlock()?.workspace;
      if (ws && flowBlocks(ws).some((b) => b !== this.getSourceBlock() && idOf(b) === v)) return null;
    }
    return v;
  });
  return field;
}

function header(block, type) {
  const spec = BLOCK_SPECS[type];
  block.setColour(spec.colour);
  block.appendDummyInput("HEAD").appendField(spec.label).appendField(idField(type), "BLOCK_ID");
  const ws = block.workspace;
  if (ws && !ws.isFlyout) block.setFieldValue(uniqueId(ws, spec.prefix), "BLOCK_ID");
}

function exits(block, type) {
  for (const name of BLOCK_SPECS[type].exits) {
    const kind = EXIT_KIND[name];
    const row = block.appendDummyInput(`ROW_${name}`).setAlign(Blockly.inputs.Align.RIGHT);
    row.appendField(new Blockly.FieldLabel("\u25CF", `exit-dot exit-${kind}`));
    row.appendField(new Blockly.FieldLabel(kind === "unknown" ? `${GHOST} ${name}` : name, `exit-label exit-${kind}`));
    row.appendField(new ExitDropdown(exitOptions), exitFieldName(name));
  }
}

const APPROVE_ICON = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="86" height="22"><rect rx="11" width="86" height="22" fill="#f28c28"/><text x="43" y="15" font-family="sans-serif" font-size="12" font-weight="700" fill="#2b2233" text-anchor="middle">Approve</text></svg>',
)}`;

/** Run the approval action on an If block. Writes APPROVED only on parse success. */
export function approveIfBlock(block) {
  const r = approveExpression(block.getFieldValue("DRAFT"));
  if (r.ok) {
    block.setFieldValue(r.expression, "APPROVED");
    block.setFieldValue("", "ERROR");
  } else {
    block.setFieldValue(r.message, "ERROR");
  }
  return r;
}

const checkbox = (v) => new Blockly.FieldCheckbox(v ? "TRUE" : "FALSE");

const DEFINITIONS = {
  Start() { header(this, "Start"); exits(this, "Start"); },
  Ask_Fact() {
    header(this, "Ask_Fact");
    this.appendDummyInput("FACT").appendField("fact id").appendField(new Blockly.FieldTextInput("fact"), "FACT_ID");
    this.appendDummyInput("PROMPT").appendField("prompt").appendField(new Blockly.FieldTextInput("Question"), "PROMPT");
    this.appendDummyInput("FLAGS").appendField("required").appendField(checkbox(true), "REQUIRED").appendField("absent allowed").appendField(checkbox(false), "ABSENT_ALLOWED");
    exits(this, "Ask_Fact");
  },
  If() {
    header(this, "If");
    this.appendDummyInput("TEXT").appendField("plain words").appendField(new Blockly.FieldTextInput(""), "CONDITION_TEXT");
    this.appendDummyInput("DRAFT_ROW").appendField("expression draft").appendField(new Blockly.FieldTextInput(""), "DRAFT")
      .appendField(new Blockly.FieldImage(APPROVE_ICON, 86, 22, "Approve expression", (field) => approveIfBlock(field.getSourceBlock())));
    this.appendDummyInput("APPROVED_ROW").appendField("approved").appendField(new Blockly.FieldLabel(""), "APPROVED");
    this.appendDummyInput("ERROR_ROW").appendField(new Blockly.FieldLabel("", "branch-error"), "ERROR");
    exits(this, "If");
  },
  Conflict_Check() {
    header(this, "Conflict_Check");
    this.appendDummyInput("FACT").appendField("fact id").appendField(new Blockly.FieldTextInput("fact"), "FACT_ID");
    this.appendDummyInput("SOURCES").appendField("sources").appendField(new Blockly.FieldTextInput(""), "SOURCES");
    exits(this, "Conflict_Check");
  },
  Stop_Request_Input() {
    header(this, "Stop_Request_Input");
    this.appendDummyInput("MISSING").appendField("missing facts").appendField(new Blockly.FieldTextInput(""), "MISSING");
  },
  Stop_Escalate() {
    header(this, "Stop_Escalate");
    this.appendDummyInput("TARGET").appendField("hand off to").appendField(new Blockly.FieldTextInput("human reviewer"), "TARGET");
  },
  Stop_Ready() { header(this, "Stop_Ready"); },
};

let registered = false;
export function registerBlocks() {
  if (registered) return;
  registered = true;
  for (const [type, init] of Object.entries(DEFINITIONS)) {
    Blockly.Blocks[BLOCK_SPECS[type].blockly] = { init };
  }
}

/** Category toolbox: the flyout stays closed until a category is clicked, so it never covers the canvas. */
const TOOLBOX_CATEGORIES = [
  { name: "Start and facts", colour: "#7b4bb3", types: ["Start", "Ask_Fact"] },
  { name: "Decisions", colour: "#3d5a99", types: ["If", "Conflict_Check"] },
  { name: "Stops", colour: "#b3262e", types: ["Stop_Request_Input", "Stop_Escalate", "Stop_Ready"] },
];
export const toolboxDefinition = () => ({
  kind: "categoryToolbox",
  contents: TOOLBOX_CATEGORIES.map((c) => ({
    kind: "category",
    name: c.name,
    colour: c.colour,
    contents: c.types.map((t) => ({ kind: "block", type: BLOCK_SPECS[t].blockly })),
  })),
});

/** Keep ids unique, rename references, and unwire exits whose target was deleted. */
export function installGuards(ws) {
  const refFields = (cb) => {
    for (const b of flowBlocks(ws)) {
      for (const name of BLOCK_SPECS[BLOCKLY_TO_FLOW[b.type]].exits) cb(b, exitFieldName(name));
    }
  };
  ws.addChangeListener((e) => {
    if (e.type === Blockly.Events.BLOCK_CREATE) {
      for (const id of e.ids ?? []) {
        const b = ws.getBlockById(id);
        if (!b || !BLOCKLY_TO_FLOW[b.type]) continue;
        const mine = idOf(b);
        if (flowBlocks(ws).some((o) => o !== b && idOf(o) === mine)) {
          setLoading(true);
          b.setFieldValue(uniqueId(ws, BLOCK_SPECS[BLOCKLY_TO_FLOW[b.type]].prefix), "BLOCK_ID");
          setLoading(false);
        }
      }
    } else if (e.type === Blockly.Events.BLOCK_CHANGE && e.element === "field" && e.name === "BLOCK_ID" && e.oldValue !== e.newValue) {
      refFields((b, f) => { if (b.getFieldValue(f) === e.oldValue) b.setFieldValue(e.newValue, f); });
    } else if (e.type === Blockly.Events.BLOCK_DELETE) {
      const ids = new Set(flowBlocks(ws).map(idOf));
      refFields((b, f) => { const v = b.getFieldValue(f); if (v && !ids.has(v)) b.setFieldValue(UNWIRED, f); });
    }
  });
}
