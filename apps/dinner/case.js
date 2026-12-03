// Dinner case mapping. The allergy fact starts UNKNOWN. A candidate is derived only from
// EngineResult.status and the Stop_Ready entry in the Trace; there is no allergy logic here.
import { applyEdit } from "../../core/engine/index.js";
import { known, absent, unknown } from "../../core/model/index.js";
import { submit } from "../shared/resolve-missing-input.js";
import { startCase as start } from "../shared/start-case.js";
import { pickDish } from "./menu.js";

export const PACK = Object.freeze({ packId: "dinner-demo", packVersion: "0.1.0" });
export const PREFERENCES = Object.freeze(["any", "italian", "mexican", "indian", "japanese"]);
export const NOTE = "A suggestion from a small synthetic menu. This app does not check ingredients and does not vouch for any dish.";
export const HANDOFF_MESSAGE = "An allergy was declared. A human reviewer needs to take over. No dinner suggestion is shown.";

/** @returns {{flow:object, result:object}} allergies, pantry and preference start UNKNOWN */
export const startCase = (flow, facts, inputRevision) => start(flow, PACK, facts, inputRevision);

const edit = (state, id, fact) => ({ ...state, result: applyEdit(state.flow, state.result, id, fact) });

/** mode: "unknown" | "none" | "declared" (declared needs the allergen text). */
export function setAllergy(state, mode, text = "") {
  if (mode === "none") return { ok: true, state: edit(state, "allergies", absent(["entered-by-user"])) };
  if (mode === "declared") {
    const t = text.trim();
    if (t === "") return { ok: false, error: "Name the allergy to declare it." };
    return { ok: true, state: edit(state, "allergies", known({ kind: "string", value: t }, ["entered-by-user"])) };
  }
  return { ok: true, state: edit(state, "allergies", unknown()) };
}

export function setPantry(state, text) {
  const t = text.trim();
  return edit(state, "pantry", t === "" ? unknown() : known({ kind: "string", value: t }, ["entered-by-user"]));
}

/** "no preference" is a confirmed absence; the preference fact is optional. */
export function setPreference(state, value) {
  return edit(state, "preference", value === "" ? absent(["entered-by-user"]) : known({ kind: "string", value }, ["entered-by-user"]));
}

export const answerMissing = (state, factId, text) => {
  const r = submit(state.flow, state.result, factId, text);
  return r.ok ? { ok: true, state: { ...state, result: r.result } } : r;
};

/** The suggested dish, or null. Shown only when the Trace ends at a Stop_Ready block. */
export function candidateOf(state) {
  const { result, flow } = state;
  if (result.status !== "READY" && result.status !== "REVIEWED") return null;
  const last = result.trace.at(-1);
  if (!last || flow.blocks[last.blockId]?.type !== "Stop_Ready") return null;
  const pantry = result.facts.pantry;
  const pref = result.facts.preference;
  return pickDish(pantry?.tag === "KNOWN" ? String(pantry.value.value) : "", pref?.tag === "KNOWN" ? String(pref.value.value) : "any");
}

/** Declared-allergy handoff message: only when the Trace ended at a Stop_Escalate block. */
export function handoffMessage(state) {
  const last = state.result.trace.at(-1);
  if (state.result.status !== "ESCALATED" || state.flow.blocks[last?.blockId]?.type !== "Stop_Escalate") return null;
  return `${HANDOFF_MESSAGE} (handoff: ${state.flow.blocks[last.blockId].handoffTarget})`;
}

export function statusLabel(state) {
  switch (state.result.status) {
    case "READY": return "Ready: a suggestion is available";
    case "REVIEWED": return "Reviewed (a record of review, not a decision)";
    case "ESCALATED": return "Escalated to a human reviewer";
    default: return "Waiting for input";
  }
}
