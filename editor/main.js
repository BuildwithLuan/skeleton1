// Editor entry: wires toolbar, If-field approval (inside blocks), Test_Run and lint panel.
// No network and no model calls. Samples and fixtures are bundled at build time.
import * as Blockly from "blockly";
import { registerBlocks, toolboxDefinition, installGuards, flowBlocks, idOf } from "./blocks/definitions.js";
import { BLOCKLY_TO_FLOW } from "./blocks/specs.js";
import { workspaceToFlow, flowToWorkspace } from "./storage/workspace.js";
import { exportFlowFile, parseFlowText, saveToStorage, restoreFromStorage } from "./storage/files.js";
import { testRun, formatFactLines, fixturesFor } from "./testrun/index.js";
import { newFlow, isEmptyStartFlow } from "./storage/new-flow.js";
import { lintReport } from "./lintpanel/index.js";
import { createOverlay } from "./connectors/overlay.js";
import { validateFlow } from "../core/schema/index.js";
import { sortFixtures } from "../core/model/index.js";
import { el, statusBadge } from "../apps/shared/dom.js";
import claimFlow from "../flows/claim.flow.json";
import dinnerFlow from "../flows/dinner.flow.json";
import releaseFlow from "../flows/release.flow.json";
import dispatchFlow from "../flows/dispatch.flow.json";
import venueFlow from "../flows/venue.flow.json";
import venueGapsFlow from "../examples/gaps/venue-gaps.flow.json";

const fixtureModules = import.meta.glob("../fixtures/*/*.json", { eager: true, import: "default" });
const allFixtures = sortFixtures(Object.values(fixtureModules));
const samples = { claim: claimFlow, dinner: dinnerFlow, release: releaseFlow, dispatch: dispatchFlow, venue: venueFlow, "venue (gaps)": venueGapsFlow };
let fixtures = [];

const $ = (id) => document.getElementById(id);
const errorMsg = (text) => { const m = el("div", "msg err", text); m.setAttribute("role", "alert"); return m; };

registerBlocks();
const theme = Blockly.Theme.defineTheme("branchHalloween", {
  name: "branchHalloween",
  base: Blockly.Themes.Classic,
  componentStyles: {
    workspaceBackgroundColour: "#fff4e0",
    toolboxBackgroundColour: "#efe2fb",
    flyoutBackgroundColour: "#efe2fb",
    flyoutOpacity: 0.95,
    scrollbarColour: "#b08fd8",
  },
});
const ws = Blockly.inject($("workspace"), { toolbox: toolboxDefinition(), theme, grid: { spacing: 24, length: 2, colour: "#f0d9b0", snap: true }, trashcan: true, media: new URL("../media/", import.meta.url).href, zoom: { controls: true, wheel: true, minScale: 0.1, maxScale: 2, startScale: 1 } });
const overlay = createOverlay(ws);
installGuards(ws);

const meta = () => ({ flowId: $("flow-id").value.trim(), flowVersion: $("flow-version").value.trim() });
const currentFlow = () => workspaceToFlow(ws, meta());

function say(text, ok) {
  const m = $("toolbar-msg");
  m.hidden = !text;
  m.textContent = text ?? "";
  m.className = `msg ${ok ? "ok" : "err"}`;
}

function loadFlow(flow) {
  $("flow-id").value = flow.flowId;
  $("flow-version").value = flow.flowVersion;
  flowToWorkspace(ws, flow);
  resetRunPanel();
  showFixturesFor(flow.flowId);
  clearHighlight();
  refreshLint();
  fitView();
}

const MIN_FIT_SCALE = 0.6;
/**
 * Zoom to fit (never above 100%, never below 0.6 so block text stays readable). If the flow fits, centre it;
 * otherwise keep 0.6 and put the Start block at the top-left so the user scrolls from the beginning.
 */
function fitView() {
  Blockly.svgResize(ws);
  const bb = ws.getBlocksBoundingBox();
  const m = ws.getMetrics();
  const w = bb.right - bb.left, h = bb.bottom - bb.top;
  if (w > 0 && h > 0) {
    const pad = 40;
    const fit = Math.min((m.viewWidth - 2 * pad) / w, (m.viewHeight - 2 * pad) / h, 1);
    const s = Math.max(fit, MIN_FIT_SCALE);
    ws.setScale(s);
    if (fit >= MIN_FIT_SCALE) {
      ws.scroll((m.viewWidth - w * s) / 2 - bb.left * s, (m.viewHeight - h * s) / 2 - bb.top * s);
    } else {
      const start = flowBlocks(ws).find((b) => BLOCKLY_TO_FLOW[b.type] === "Start");
      const p = start ? start.getRelativeToSurfaceXY() : { x: bb.left, y: bb.top };
      ws.scroll(pad - p.x * s, pad - p.y * s);
    }
  }
  overlay.drawNow();
}

// ---- lint panel
function focusBlock(flowId) {
  const b = flowBlocks(ws).find((x) => idOf(x) === flowId);
  if (!b) return;
  b.select();
  ws.centerOnBlock(b.id);
}
function refreshLint() {
  const out = $("lint-out");
  out.replaceChildren();
  const { schemaError, findings } = lintReport(currentFlow());
  if (schemaError) { out.append(errorMsg(`schema: ${schemaError.path}: ${schemaError.message}`)); return; }
  if (findings.length === 0) { out.append(el("div", "msg ok", "No findings.")); return; }
  const ul = el("ul", "findings");
  for (const f of findings) {
    const b = el("button", null, `${f.ruleId} ${f.blockId}: ${f.message} Fix: ${f.suggestedFix}`);
    b.addEventListener("click", () => focusBlock(f.blockId));
    const li = el("li");
    li.append(b);
    ul.append(li);
  }
  out.append(ul);
}

// ---- test run
function clearHighlight() {
  for (const b of ws.getAllBlocks(false)) b.getSvgRoot()?.classList.remove("trace-hit");
  overlay.setTaken([]);
}
function applyHighlight(ids, edges) {
  clearHighlight();
  const set = new Set(ids);
  for (const b of flowBlocks(ws)) if (set.has(idOf(b))) b.getSvgRoot()?.classList.add("trace-hit");
  overlay.setTaken(edges);
}
function traceList(trace) {
  const ol = el("ol", "trace");
  for (const t of trace) {
    const refs = t.evidenceRefs.length ? ` [${t.evidenceRefs.join(", ")}]` : "";
    ol.append(el("li", null, `${t.blockId} (${t.exit}): ${t.reason}${refs}`));
  }
  return ol;
}
function runTest() {
  const out = $("run-out");
  out.replaceChildren();
  const flow = currentFlow();
  const v = validateFlow(flow);
  if (!v.ok) { out.append(errorMsg(`cannot run: ${v.error.path}: ${v.error.message}`)); return; }
  const r = testRun(flow, $("facts").value);
  if (!r.ok) { out.append(errorMsg(r.error)); clearHighlight(); return; }
  applyHighlight(r.highlighted, r.takenEdges);
  out.append(statusBadge(r.result.status), el("p", "versions", `${r.result.protocol} / flow ${r.result.flowId} ${r.result.flowVersion}`), traceList(r.result.trace));
}
$("btn-run").addEventListener("click", runTest);
const fixtureSel = $("fixture");
/** Offer only the fixtures written for the loaded flow. */
function showFixturesFor(flowId) {
  fixtures = fixturesFor(allFixtures, flowId);
  fixtureSel.replaceChildren(new Option("Typed facts", ""));
  fixtures.forEach((f, i) => fixtureSel.append(new Option(f.name, String(i))));
}
fixtureSel.addEventListener("change", () => {
  const f = fixtureSel.value === "" ? null : fixtures[Number(fixtureSel.value)];
  if (f) $("facts").value = formatFactLines(f.case.facts);
});

/** Drop the facts text, the last run output and the fixture choice, so they never sit beside a different flow. */
function resetRunPanel() {
  $("facts").value = "";
  $("run-out").replaceChildren();
  fixtureSel.value = "";
}

// ---- toolbar
$("btn-new").addEventListener("click", () => {
  if (!isEmptyStartFlow(currentFlow()) && !window.confirm("Replace the current flow with an empty one? Unsaved changes are lost.")) return;
  loadFlow(newFlow());
  say("New flow my-flow started. Add blocks from the toolbox.", true);
});
$("btn-export").addEventListener("click", () => {
  const flow = currentFlow();
  const v = validateFlow(flow);
  if (!v.ok) { say(`not exported: ${v.error.path}: ${v.error.message}`, false); return; }
  exportFlowFile(flow);
  say("Exported.", true);
});
$("btn-import").addEventListener("click", () => $("file-import").click());
$("file-import").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  const r = parseFlowText(await file.text());
  if (!r.ok) { say(`import failed, current flow kept: ${r.error}`, false); return; }
  loadFlow(r.flow);
  say(`Imported ${file.name}.`, true);
});
$("btn-save").addEventListener("click", () => {
  const r = saveToStorage(window.localStorage, currentFlow());
  say(r.ok ? "Saved in this browser." : `not saved: ${r.error}`, r.ok);
});
$("btn-restore").addEventListener("click", () => {
  const r = restoreFromStorage(window.localStorage);
  if (!r.ok) { say(`restore failed, current flow kept: ${r.error}`, false); return; }
  loadFlow(r.flow);
  say("Restored.", true);
});
for (const name of Object.keys(samples)) $("sample").append(new Option(name, name));
$("btn-sample").addEventListener("click", () => {
  const f = samples[$("sample").value];
  if (f) { loadFlow(f); say(`Loaded sample ${f.flowId}.`, true); }
});

// Re-lint on every flow change; ignore UI-only events (selection, drag, viewport).
let timer = null;
ws.addChangeListener((e) => {
  if (e.isUiEvent) return;
  clearTimeout(timer);
  timer = setTimeout(refreshLint, 60);
});
window.addEventListener("resize", () => Blockly.svgResize(ws));

loadFlow(claimFlow);
