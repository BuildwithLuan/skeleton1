// Claim case mapping. Facts live in the Engine result; every change goes through
// core/engine (applyEdit via apps/shared). No flow-interpretation logic here.
import { acknowledge, applyEdit } from "../../core/engine/index.js";
import { known, absent, unknown } from "../../core/model/index.js";
import { submit } from "../shared/resolve-missing-input.js";
import { startCase as start } from "../shared/start-case.js";

export const PACK = Object.freeze({ packId: "claim-demo", packVersion: "0.1.0" });
export const ACCOUNTS = Object.freeze(["accountA", "accountB"]);
export const DATE_FIELDS = Object.freeze([
  { key: "dateOfLoss", label: "Date of loss" },
  { key: "inspectionDate", label: "Inspection date" },
  { key: "reportingDate", label: "Reporting date" },
]);
export const READY_LABEL = "Investigation checklist ready";
export const NOT_A_DECISION = "This page lists what to investigate. It does not produce a decision of any kind.";

export const factIdOf = (field, account) => `${field}@${account}`;

/** @returns {{flow:object, result:object}} */
export const startCase = (flow, facts, inputRevision) => start(flow, PACK, facts, inputRevision);

function isIsoDate(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const d = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === text;
}

const refsFrom = (evidence) => (evidence.trim() ? [evidence.trim()] : ["entered-by-user"]);

/**
 * Set one account date. `absent: true` records confirmed absence; blank text is UNKNOWN.
 * @returns {{ok:true, result:object}|{ok:false, error:string}}
 */
export function setAccountDate(state, field, account, { text = "", absent: isAbsent = false, evidence = "" } = {}) {
  const refs = refsFrom(evidence);
  const t = text.trim();
  let fact;
  if (isAbsent) fact = absent(refs);
  else if (t === "") fact = unknown();
  else if (isIsoDate(t)) fact = known({ kind: "date", value: t }, refs);
  else return { ok: false, error: `"${t}" is not a date. Use YYYY-MM-DD.` };
  return { ok: true, result: applyEdit(state.flow, state.result, factIdOf(field, account), fact) };
}

export function setRoofPhoto(state, text, evidence = "") {
  const t = text.trim();
  const refs = refsFrom(evidence);
  const fact = t === "" ? unknown() : known({ kind: "string", value: t }, refs);
  return { ok: true, result: applyEdit(state.flow, state.result, "roofPhoto", fact) };
}

export const acknowledgeResult = (state, by) => acknowledge(state.result, by);

/** Exactly the evidence refs recorded on one fact. */
export const evidenceFor = (result, factId) => [...(result.facts[factId]?.evidenceRefs ?? [])];

/** Visible status text. READY never reads as a decision. */
export function statusLabel(state) {
  const { result } = state;
  switch (result.status) {
    case "READY": return READY_LABEL;
    case "REVIEWED": return `Reviewed by ${result.review.acknowledgedBy}. This records a review, not a decision.`;
    case "ESCALATED": return `Escalated for handoff to ${handoffTarget(state)}`;
    default: return "Waiting for input";
  }
}

function handoffTarget({ flow, result }) {
  const last = result.trace.at(-1);
  return flow.blocks[last?.blockId]?.handoffTarget ?? "reviewer";
}

/** Handoff preview from the Trace; null unless the result is ESCALATED. */
export function handoffPreview(state) {
  if (state.result.status !== "ESCALATED") return null;
  const conflicts = state.result.trace.filter((t) => t.exit === "conflict");
  return {
    target: handoffTarget(state),
    reasons: conflicts.map((t) => t.reason),
    evidenceRefs: [...new Set(conflicts.flatMap((t) => t.evidenceRefs))],
    note: "Routing note only. It states what disagrees, not what should happen to the claim.",
  };
}

/** Resolve_Missing_Input answer; date facts must be YYYY-MM-DD. */
export function answerMissing(state, factId, text) {
  const isDateFact = DATE_FIELDS.some((f) => factId.startsWith(`${f.key}@`));
  if (isDateFact && text.trim() !== "" && !isIsoDate(text.trim())) return { ok: false, error: `"${text.trim()}" is not a date. Use YYYY-MM-DD.` };
  return submit(state.flow, state.result, factId, text);
}
