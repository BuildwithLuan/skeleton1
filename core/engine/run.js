// Engine: pure graph walk over a schema-valid Flow. No I/O, no clocks, no randomness.
//
// Conflict_Check convention: the compared values of `factId` across `sources`
// are the facts keyed `${factId}@${source}` (see conflictKey).
// Status comes from the Stop block that the walk reaches; the one exception is a Stop_Ready reached
// while a required fact is unresolved, which yields WAITING_INPUT (fail-closed backstop for flows that fail lint). A review record
// supplied in the context is carried forward only when its inputRevision,
// packVersion and flowVersion match the current case; a carried matching record
// on a walk that reaches Stop_Ready yields REVIEWED (the record, not the walk,
// produces it). Otherwise review is null.
//
// The backstop above checks the required Ask_Fact blocks of the whole flow, not only the ones on the walked
// path. A required fact on a branch that was not visited therefore also withholds READY. This is the safe
// direction, and for flows that pass L4 it gives the same result as checking only visited blocks.
import { protocol, Status, makeEngineResult, makeTraceEntry, unknown as unknownFact } from "../model/index.js";
import { validateFlow } from "../schema/index.js";
import { parse, evaluate, factIdsOf } from "../expr/index.js";

/** Thrown when a Flow is rejected (schema error) or cannot be walked (structure error). */
export class FlowError extends Error {
  constructor(kind, path, message) {
    super(`${path}: ${message}`);
    this.name = "FlowError";
    this.kind = kind; // "schema" | "structure"
    this.path = path;
  }
}

export const conflictKey = (factId, source) => `${factId}@${source}`;

/** Fact states that satisfy a requirement given absentAllowed. */
export function isResolved(fact, absentAllowed) {
  return fact.tag === "KNOWN" || (fact.tag === "ABSENT" && absentAllowed === true);
}

function normalizeFact(f) {
  if (f && f.tag === "KNOWN" && f.value && typeof f.value === "object") {
    return { tag: "KNOWN", value: f.value, evidenceRefs: Array.isArray(f.evidenceRefs) ? [...f.evidenceRefs] : [] };
  }
  if (f && f.tag === "ABSENT") return { tag: "ABSENT", evidenceRefs: Array.isArray(f.evidenceRefs) ? [...f.evidenceRefs] : [] };
  return unknownFact(); // anything else is treated as no information
}

const refsOf = (facts, ids) => {
  const out = [];
  for (const id of ids) for (const r of (Object.hasOwn(facts, id) ? facts[id].evidenceRefs : undefined) ?? []) if (!out.includes(r)) out.push(r);
  return out;
};

const sameLiteral = (a, b) => a.kind === b.kind && a.value === b.value;

function conflictOutcome(block, facts) {
  const keys = block.sources.map((s) => conflictKey(block.factId, s));
  const vals = keys.map((k) => facts[k]);
  if (keys.length === 0 || vals.some((f) => f.tag !== "KNOWN")) {
    return { exit: "unknown", keys, reason: `${block.factId}: a compared source value is not KNOWN` };
  }
  const allSame = vals.every((f) => sameLiteral(f.value, vals[0].value));
  return allSame
    ? { exit: "agree", keys, reason: `${block.factId}: all ${keys.length} source values are equal` }
    : { exit: "conflict", keys, reason: `${block.factId}: source values differ` };
}

/**
 * Normalised facts: every raw fact cleaned, every Ask_Fact and Conflict_Check source key present (UNKNOWN by default).
 * The map has no prototype, so `__proto__`, `constructor` and the like are ordinary keys (Requirement 1.9).
 */
function prepareFacts(flow, rawFacts) {
  const facts = Object.create(null);
  for (const id of Object.keys(rawFacts ?? {})) facts[id] = normalizeFact(rawFacts[id]);
  for (const b of Object.values(flow.blocks)) {
    if (b.type === "Ask_Fact" && !Object.hasOwn(facts, b.id)) facts[b.id] = unknownFact();
    if (b.type === "Conflict_Check") for (const s of b.sources) { const k = conflictKey(b.factId, s); if (!Object.hasOwn(facts, k)) facts[k] = unknownFact(); }
  }
  return facts;
}

/** Required Ask_Fact ids that are not resolved (deduplicated, in declaration order). */
function unresolvedRequiredFacts(flow, facts) {
  const ids = Object.values(flow.blocks)
    .filter((b) => b.type === "Ask_Fact" && b.required && !isResolved(facts[b.id], b.absentAllowed))
    .map((b) => b.id);
  return [...new Set(ids)];
}

/** Evaluate an If block: the exit to take, the reason text and the facts read. */
function ifOutcome(block, blockId, facts) {
  let t = "unknown", ids = [], reason = "empty expression";
  if (block.expression.trim() !== "") {
    const p = parse(block.expression);
    if (!p.ok) throw new FlowError("schema", `blocks.${blockId}.expression`, p.error.message);
    t = evaluate(p.expr, facts);
    ids = factIdsOf(p.expr);
    reason = `${block.expression} -> ${t}`;
  }
  const exit = t === "true" ? "yes" : t === "false" ? "no" : "unknown";
  return { exit, reason, ids };
}

/** Review survives only while inputRevision, packVersion and flowVersion all match; only a READY walk becomes REVIEWED. */
function settleReview(rv, status, current) {
  const matches = rv && rv.inputRevision === current.inputRevision && rv.packVersion === current.packVersion && rv.flowVersion === current.flowVersion;
  return matches && status === Status.READY ? { review: { ...rv }, status: Status.REVIEWED } : { review: null, status };
}

/**
 * @param {unknown} flowJson
 * @param {Record<string, any>} rawFacts
 * @param {{packId:string, packVersion:string, inputRevision:number, review?:object|null}} context
 * @returns {import("../model/index.js").EngineResult}
 * @throws {FlowError}
 */
export function run(flowJson, rawFacts, context) {
  const v = validateFlow(flowJson);
  if (!v.ok) throw new FlowError("schema", v.error.path, v.error.message);
  const flow = v.flow;
  const { packId, packVersion, inputRevision } = context;

  const facts = prepareFacts(flow, rawFacts);
  const factOf = (id) => (Object.hasOwn(facts, id) ? facts[id] : unknownFact());

  const trace = [];
  const visited = new Set();
  const askedRequired = []; // {id, absentAllowed} of visited required Ask_Fact blocks
  let status = null;
  let cur = flow.start;
  let lastRefs = [];

  const stop = (block, reason, newStatus, missing) => {
    const entry = makeTraceEntry(cur, "stop", reason, { ruleId: block.type, evidenceRefs: lastRefs });
    if (missing) entry.missing = missing;
    trace.push(entry);
    status = newStatus;
  };

  while (status === null) {
    const block = flow.blocks[cur];
    if (!block) throw new FlowError("structure", `blocks.${cur}`, "exit targets a block that does not exist");
    if (visited.has(cur)) throw new FlowError("structure", `blocks.${cur}`, "flow loops back to a visited block");
    visited.add(cur);
    const next = (exit, reason, refs = [], target) => {
      trace.push(makeTraceEntry(cur, exit, reason, { ruleId: block.type, evidenceRefs: refs }));
      lastRefs = refs;
      if (target === null || target === undefined) {
        throw new FlowError("structure", `blocks.${cur}.exits.${exit}`, "exit is not wired");
      }
      cur = target;
    };
    switch (block.type) {
      case "Start":
        next("next", "start", [], block.exits.next);
        break;
      case "Ask_Fact": {
        const f = factOf(block.id);
        const ok = isResolved(f, block.absentAllowed);
        if (block.required) askedRequired.push({ id: block.id, absentAllowed: block.absentAllowed });
        next("next", `${block.id} is ${f.tag}; ${block.required ? "required" : "optional"}; ${ok ? "satisfied" : "not satisfied"}`, refsOf(facts, [block.id]), block.exits.next);
        break;
      }
      case "If": {
        const o = ifOutcome(block, cur, facts);
        next(o.exit, o.reason, refsOf(facts, o.ids), block.exits[o.exit]);
        break;
      }
      case "Conflict_Check": {
        const o = conflictOutcome(block, facts);
        next(o.exit, o.reason, refsOf(facts, o.keys), block.exits[o.exit]);
        break;
      }
      case "Stop_Request_Input": {
        const unresolved = (a) => !isResolved(factOf(a.id), a.absentAllowed);
        const allowed = Object.fromEntries(askedRequired.map((a) => [a.id, a.absentAllowed]));
        let missing = block.missing.filter((id) => !isResolved(factOf(id), allowed[id] === true));
        if (missing.length === 0) missing = askedRequired.filter(unresolved).map((a) => a.id);
        stop(block, `waiting for input: ${missing.join(", ") || "none named"}`, Status.WAITING_INPUT, missing);
        break;
      }
      case "Stop_Escalate":
        stop(block, `escalated to ${block.handoffTarget}`, Status.ESCALATED);
        break;
      case "Stop_Ready": {
        // Fail-closed backstop (Req 2.8, 4.5): a flow that fails lint L4 must still never report READY
        // while a required fact is unresolved. Lint-clean flows never take this branch.
        const missing = unresolvedRequiredFacts(flow, facts);
        if (missing.length > 0) stop(block, `ready withheld: required fact(s) unresolved: ${missing.join(", ")}`, Status.WAITING_INPUT, missing);
        else stop(block, "ready: all required facts satisfied", Status.READY);
        break;
      }
      default:
        throw new FlowError("structure", `blocks.${cur}`, "unknown block type");
    }
  }

  const settled = settleReview(context.review ?? null, status, { inputRevision, packVersion, flowVersion: flow.flowVersion });
  return makeEngineResult({ packId, packVersion, flowId: flow.flowId, flowVersion: flow.flowVersion, inputRevision, facts, status: settled.status, trace, review: settled.review });
}
