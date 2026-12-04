// Pure conversion between Flow JSON and editor block descriptors. No Blockly import.
// Descriptor: { id, type, props, exits, x, y }
//   props per type: Ask_Fact {factId, prompt, required, absentAllowed}; If {expression, conditionText};
//   Conflict_Check {factId, sources[]}; Stop_Request_Input {missing[]}; Stop_Escalate {handoffTarget}
import { BLOCK_SPECS } from "../blocks/specs.js";

const GAP_X = 70;
// Approximate rendered block widths (px). Keep in step with the size Blockly renders; recheck after any block rendering change.
// Column x = sum of previous column widths + gaps; row y = sum of previous row heights + gaps.
const WIDTH = { Start: 130, Ask_Fact: 360, If: 320, Conflict_Check: 280, Stop_Request_Input: 240, Stop_Escalate: 220, Stop_Ready: 150 };
const GAP_Y = 30;
// Approximate rendered block heights (px). Same caveat as WIDTH. Used so stacked blocks in a column do not overlap.
const HEIGHT = { Start: 90, Ask_Fact: 190, If: 290, Conflict_Check: 220, Stop_Request_Input: 80, Stop_Escalate: 80, Stop_Ready: 60 };

const propsOf = (b) => {
  switch (b.type) {
    case "Ask_Fact": return { factId: b.id, prompt: b.prompt, required: b.required, absentAllowed: b.absentAllowed };
    case "If": return { expression: b.expression, conditionText: typeof b.conditionText === "string" ? b.conditionText : "" };
    case "Conflict_Check": return { factId: b.factId, sources: [...b.sources] };
    case "Stop_Request_Input": return { missing: [...b.missing] };
    case "Stop_Escalate": return { handoffTarget: b.handoffTarget };
    default: return {};
  }
};

/**
 * Top-to-bottom layout. Row = graph depth (breadth-first from start). The first wired exit of a block
 * keeps its column, so a linear chain stacks vertically in one column; each further exit (and any block
 * whose cell is already taken) opens a new column, so siblings at the same depth sit side by side.
 * Unreachable blocks go to a trailing row.
 */
function layout(flow) {
  const ids = Object.keys(flow.blocks);
  const targets = (id) => Object.values(flow.blocks[id].exits ?? {}).filter((t) => typeof t === "string" && flow.blocks[t]);
  const level = new Map();
  const queue = [];
  if (flow.blocks[flow.start]) { level.set(flow.start, 0); queue.push(flow.start); }
  while (queue.length) {
    const id = queue.shift();
    for (const t of targets(id)) if (!level.has(t)) { level.set(t, level.get(id) + 1); queue.push(t); }
  }
  const maxLevel = Math.max(-1, ...level.values());
  const col = new Map();
  const taken = new Set(); // "row,col"
  let nextCol = 0;
  const place = (id, preferred) => {
    const row = level.get(id);
    let c = preferred;
    if (c === undefined || taken.has(`${row},${c}`)) c = nextCol++;
    taken.add(`${row},${c}`);
    col.set(id, c);
    nextCol = Math.max(nextCol, c + 1);
  };
  // Depth-first so a chain finishes before the next sibling opens a column.
  const walk = (id, preferred) => {
    place(id, preferred);
    let first = true;
    for (const t of targets(id)) {
      if (level.get(t) === level.get(id) + 1 && !col.has(t)) { walk(t, first ? col.get(id) : undefined); first = false; }
    }
  };
  if (level.has(flow.start)) walk(flow.start, 0);
  const rowOf = (id) => (level.has(id) ? level.get(id) : maxLevel + 1);
  for (const id of ids) if (!col.has(id)) place(id, level.has(id) ? undefined : (taken.has(`${maxLevel + 1},0`) ? undefined : 0));
  const colW = new Map(), rowH = new Map();
  for (const id of ids) {
    const t = flow.blocks[id].type;
    colW.set(col.get(id), Math.max(colW.get(col.get(id)) ?? 0, WIDTH[t] ?? 250));
    rowH.set(rowOf(id), Math.max(rowH.get(rowOf(id)) ?? 0, HEIGHT[t] ?? 200));
  }
  const colX = new Map(), rowY = new Map();
  let x = 0;
  for (const c of [...colW.keys()].sort((p, q) => p - q)) { colX.set(c, x); x += colW.get(c) + GAP_X; }
  let y = 0;
  for (const r of [...rowH.keys()].sort((p, q) => p - q)) { rowY.set(r, y); y += rowH.get(r) + GAP_Y; }
  const pos = {};
  for (const id of ids) pos[id] = { x: colX.get(col.get(id)), y: rowY.get(rowOf(id)) };
  return pos;
}

/** @param {object} flow a schema-valid Flow (extra `conditionText` on If is kept) */
export function flowToDescriptors(flow) {
  const pos = layout(flow);
  return Object.keys(flow.blocks).map((id) => {
    const b = flow.blocks[id];
    return { id, type: b.type, props: propsOf(b), exits: { ...(b.exits ?? {}) }, x: pos[id].x, y: pos[id].y };
  });
}

const splitList = (v) => (Array.isArray(v) ? v : String(v ?? "").split(",")).map((s) => String(s).trim()).filter((s) => s !== "");

/** Build Flow JSON. Dangling or empty exit targets become null (unwired). */
export function descriptorsToFlow(meta, descriptors) {
  const ids = new Set(descriptors.map((d) => d.id));
  const blocks = {};
  for (const d of descriptors) {
    const spec = BLOCK_SPECS[d.type];
    const exits = {};
    for (const name of spec.exits) {
      const t = d.exits?.[name];
      exits[name] = typeof t === "string" && t !== "" && ids.has(t) ? t : null;
    }
    const p = d.props ?? {};
    let b;
    switch (d.type) {
      case "Start": b = { type: "Start", exits }; break;
      case "Ask_Fact": b = { type: "Ask_Fact", id: String(p.factId ?? ""), prompt: String(p.prompt ?? ""), required: p.required === true, absentAllowed: p.absentAllowed === true, exits }; break;
      case "If":
        b = { type: "If", expression: String(p.expression ?? ""), exits };
        if (p.conditionText) b.conditionText = String(p.conditionText);
        break;
      case "Conflict_Check": b = { type: "Conflict_Check", factId: String(p.factId ?? ""), sources: splitList(p.sources), exits }; break;
      case "Stop_Request_Input": b = { type: "Stop_Request_Input", missing: splitList(p.missing) }; break;
      case "Stop_Escalate": b = { type: "Stop_Escalate", handoffTarget: String(p.handoffTarget ?? "") }; break;
      default: b = { type: "Stop_Ready" };
    }
    blocks[d.id] = b;
  }
  const start = descriptors.find((d) => d.type === "Start");
  return { flowId: meta.flowId, flowVersion: meta.flowVersion, start: start ? start.id : "", blocks };
}
