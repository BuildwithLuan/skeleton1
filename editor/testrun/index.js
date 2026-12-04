// Test_Run: run core/engine on the exported Flow with typed facts or a fixture.
// Facts text, one per line:  factId = value [| evidenceRef, evidenceRef]
// value: UNKNOWN | ABSENT | YYYY-MM-DD | number | true | false | any other text.
import { run, FlowError } from "../../core/engine/index.js";
import { isIsoDate, looksLikeIsoDate } from "../../core/model/index.js";
import { takenEdgeKeys } from "../connectors/edges.js";

function literalOf(text) {
  if (isIsoDate(text)) return { kind: "date", value: text };
  if (text === "true" || text === "false") return { kind: "boolean", value: text === "true" };
  if (text !== "" && Number.isFinite(Number(text))) return { kind: "number", value: Number(text) };
  return { kind: "string", value: text };
}

/** @returns {{ok:true, facts:object}|{ok:false, error:string}} */
export function parseFactLines(text) {
  const facts = Object.create(null); // ordinary keys: a fact id such as "__proto__" must not touch the prototype
  const lines = String(text ?? "").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line === "" || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq < 1) return { ok: false, error: `line ${i + 1}: expected "factId = value"` };
    const id = line.slice(0, eq).trim();
    const [rawValue, rawRefs = ""] = line.slice(eq + 1).split("|");
    const value = rawValue.trim();
    const refs = rawRefs.split(",").map((s) => s.trim()).filter(Boolean);
    if (value === "") return { ok: false, error: `line ${i + 1}: value is empty (use UNKNOWN)` };
    if (value === "UNKNOWN") facts[id] = { tag: "UNKNOWN" };
    else if (value === "ABSENT") facts[id] = { tag: "ABSENT", evidenceRefs: refs };
    else if (looksLikeIsoDate(value) && !isIsoDate(value)) return { ok: false, error: `line ${i + 1}: "${value}" is not a calendar date (use YYYY-MM-DD with a real month and day)` };
    else facts[id] = { tag: "KNOWN", value: literalOf(value), evidenceRefs: refs };
  }
  return { ok: true, facts };
}

export function formatFactLines(facts) {
  return Object.entries(facts).map(([id, f]) => {
    if (f.tag === "UNKNOWN") return `${id} = UNKNOWN`;
    const refs = f.evidenceRefs?.length ? ` | ${f.evidenceRefs.join(", ")}` : "";
    return `${id} = ${f.tag === "ABSENT" ? "ABSENT" : String(f.value.value)}${refs}`;
  }).join("\n");
}

/** Fixtures whose flowId matches the loaded flow, in the given order. */
export const fixturesFor = (all, flowId) => all.filter((f) => f.flowId === flowId);

/**
 * @returns {{ok:true, result:object, highlighted:string[]}|{ok:false, error:string}}
 * `highlighted` holds the blockId of every Trace entry, in visit order.
 * `takenEdges` holds "blockId|exit" for each exit the run followed.
 */
export function testRun(flow, factsText, { packId = "editor-test-run", packVersion = "0.0.0" } = {}) {
  const parsed = parseFactLines(factsText);
  if (!parsed.ok) return parsed;
  try {
    const result = run(flow, parsed.facts, { packId, packVersion, inputRevision: 0 });
    return { ok: true, result, highlighted: result.trace.map((t) => t.blockId), takenEdges: takenEdgeKeys(result.trace) };
  } catch (e) {
    if (e instanceof FlowError) return { ok: false, error: e.message };
    throw e;
  }
}
