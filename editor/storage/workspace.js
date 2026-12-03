// workspaceToFlow / flowToWorkspace: the one conversion used by export,
// browser storage and Test_Run, so all three exercise the same Flow JSON.
import * as Blockly from "blockly";
import { BLOCK_SPECS, BLOCKLY_TO_FLOW, exitFieldName } from "../blocks/specs.js";
import { flowBlocks, idOf, setLoading } from "../blocks/definitions.js";
import { descriptorsToFlow, flowToDescriptors } from "./flow-model.js";

const bool = (b, f) => b.getFieldValue(f) === "TRUE";

function blockToDescriptor(b) {
  const type = BLOCKLY_TO_FLOW[b.type];
  const g = (f) => b.getFieldValue(f);
  let props = {};
  switch (type) {
    case "Ask_Fact": props = { factId: g("FACT_ID"), prompt: g("PROMPT"), required: bool(b, "REQUIRED"), absentAllowed: bool(b, "ABSENT_ALLOWED") }; break;
    case "If": props = { expression: g("APPROVED") ?? "", conditionText: g("CONDITION_TEXT") ?? "" }; break;
    case "Conflict_Check": props = { factId: g("FACT_ID"), sources: g("SOURCES") }; break;
    case "Stop_Request_Input": props = { missing: g("MISSING") }; break;
    case "Stop_Escalate": props = { handoffTarget: g("TARGET") }; break;
    default: break;
  }
  const exits = {};
  for (const name of BLOCK_SPECS[type].exits) exits[name] = g(exitFieldName(name)) || null;
  return { id: idOf(b), type, props, exits };
}

/** @param {{flowId:string, flowVersion:string}} meta */
export function workspaceToFlow(ws, meta) {
  return descriptorsToFlow(meta, flowBlocks(ws).map(blockToDescriptor));
}

/** Replace the workspace content with `flow` (a schema-valid Flow). */
export function flowToWorkspace(ws, flow) {
  Blockly.Events.disable();
  setLoading(true);
  try {
    ws.clear();
    const descs = flowToDescriptors(flow);
    const made = descs.map((d) => {
      const b = ws.newBlock(BLOCK_SPECS[d.type].blockly);
      b.setFieldValue(d.id, "BLOCK_ID");
      const p = d.props;
      const set = (f, v) => b.setFieldValue(v, f);
      switch (d.type) {
        case "Ask_Fact": set("FACT_ID", p.factId); set("PROMPT", p.prompt); set("REQUIRED", p.required ? "TRUE" : "FALSE"); set("ABSENT_ALLOWED", p.absentAllowed ? "TRUE" : "FALSE"); break;
        case "If": set("CONDITION_TEXT", p.conditionText); set("DRAFT", p.expression); set("APPROVED", p.expression); break;
        case "Conflict_Check": set("FACT_ID", p.factId); set("SOURCES", p.sources.join(", ")); break;
        case "Stop_Request_Input": set("MISSING", p.missing.join(", ")); break;
        case "Stop_Escalate": set("TARGET", p.handoffTarget); break;
        default: break;
      }
      if (ws.rendered) { b.initSvg(); }
      b.moveBy(d.x, d.y);
      return b;
    });
    descs.forEach((d, i) => {
      for (const [name, target] of Object.entries(d.exits)) made[i].setFieldValue(target ?? "", exitFieldName(name));
    });
    if (ws.rendered) made.forEach((b) => b.render());
  } finally {
    setLoading(false);
    Blockly.Events.enable();
  }
}
