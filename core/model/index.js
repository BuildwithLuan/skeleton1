// Shared model types and constructors for BranchKit core. Pure data, no I/O.

/** State Contract protocol identifier. */
export const protocol = "branch/0.1";

/** Status values of an EngineResult. */
export const Status = Object.freeze({
  WAITING_INPUT: "WAITING_INPUT",
  ESCALATED: "ESCALATED",
  READY: "READY",
  REVIEWED: "REVIEWED",
});

/** Block types. */
export const BlockType = Object.freeze({
  Start: "Start",
  Ask_Fact: "Ask_Fact",
  If: "If",
  Conflict_Check: "Conflict_Check",
  Stop_Request_Input: "Stop_Request_Input",
  Stop_Escalate: "Stop_Escalate",
  Stop_Ready: "Stop_Ready",
});

/**
 * @typedef {string} BlockId
 * @typedef {string} FactId
 * @typedef {"WAITING_INPUT"|"ESCALATED"|"READY"|"REVIEWED"} Status
 *
 * @typedef {{kind:"number", value:number}
 *   | {kind:"string", value:string}
 *   | {kind:"date", value:string}
 *   | {kind:"boolean", value:boolean}} Literal
 *
 * @typedef {{tag:"KNOWN", value:Literal, evidenceRefs:string[]}
 *   | {tag:"ABSENT", evidenceRefs:string[]}
 *   | {tag:"UNKNOWN"}} Fact
 *
 * @typedef {{type:"Start", exits:{next:BlockId}}
 *   | {type:"Ask_Fact", id:FactId, prompt:string, required:boolean, absentAllowed:boolean, exits:{next:BlockId}}
 *   | {type:"If", expression:string, exits:{yes:BlockId, no:BlockId, unknown:BlockId}}
 *   | {type:"Conflict_Check", factId:FactId, sources:string[], exits:{agree:BlockId, conflict:BlockId, unknown:BlockId}}
 *   | {type:"Stop_Request_Input", missing:FactId[]}
 *   | {type:"Stop_Escalate", handoffTarget:string}
 *   | {type:"Stop_Ready"}} Block
 *
 * @typedef {{flowId:string, flowVersion:string, start:BlockId, blocks:Record<BlockId, Block>}} Flow
 * @typedef {{facts:Record<FactId, Fact>, inputRevision:number}} Case
 * @typedef {{blockId:BlockId, ruleId:string|null, exit:string, reason:string, evidenceRefs:string[]}} TraceEntry
 * @typedef {{acknowledgedBy:string, inputRevision:number, packVersion:string, flowVersion:string}} ReviewRecord
 * @typedef {{protocol:"branch/0.1", packId:string, packVersion:string, flowId:string, flowVersion:string,
 *   inputRevision:number, facts:Record<FactId, Fact>, status:Status, trace:TraceEntry[],
 *   review:ReviewRecord|null}} EngineResult
 * @typedef {{ruleId:"L1"|"L2"|"L3"|"L4"|"L5", blockId:BlockId, message:string, suggestedFix:string}} Finding
 * @typedef {{name:string, case:Case, flowId:string, expectedStatus:Status}} Fixture
 */

// Literal constructors
export const num = (value) => ({ kind: "number", value });
export const str = (value) => ({ kind: "string", value });
export const date = (value) => ({ kind: "date", value });

/** True when the text has the shape YYYY-MM-DD, whether or not it is a real date. */
export const looksLikeIsoDate = (text) => typeof text === "string" && /^\d{4}-\d{2}-\d{2}$/.test(text);

/**
 * The one calendar-date check (Requirement 10.6): `YYYY-MM-DD`, month 1-12, day within the month, Gregorian leap
 * years. Plain arithmetic, no Date object (Date.UTC maps years 0-99 to 1900-1999). Years 0000 to 9999 are accepted.
 */
export function isIsoDate(text) {
  if (!looksLikeIsoDate(text)) return false;
  const y = Number(text.slice(0, 4)), mo = Number(text.slice(5, 7)), d = Number(text.slice(8, 10));
  if (mo < 1 || mo > 12 || d < 1) return false;
  const leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
  return d <= [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1];
}
export const bool = (value) => ({ kind: "boolean", value });

// Fact constructors
/** @returns {Fact} */
export const known = (value, evidenceRefs = []) => ({ tag: "KNOWN", value, evidenceRefs: [...evidenceRefs] });
/** @returns {Fact} */
export const absent = (evidenceRefs = []) => ({ tag: "ABSENT", evidenceRefs: [...evidenceRefs] });
/** @returns {Fact} */
export const unknown = () => ({ tag: "UNKNOWN" });

// Block constructors
export const startBlock = (next) => ({ type: "Start", exits: { next } });
export const askFact = (id, prompt, next, { required = true, absentAllowed = false } = {}) => ({
  type: "Ask_Fact", id, prompt, required, absentAllowed, exits: { next },
});
export const ifBlock = (expression, yes, no, unknownExit) => ({
  type: "If", expression, exits: { yes, no, unknown: unknownExit },
});
export const conflictCheck = (factId, sources, agree, conflict, unknownExit) => ({
  type: "Conflict_Check", factId, sources: [...sources], exits: { agree, conflict, unknown: unknownExit },
});
export const stopRequestInput = (missing = []) => ({ type: "Stop_Request_Input", missing: [...missing] });
export const stopEscalate = (handoffTarget) => ({ type: "Stop_Escalate", handoffTarget });
export const stopReady = () => ({ type: "Stop_Ready" });

// Flow / Trace / Review / Finding / Result constructors
export const makeFlow = (flowId, flowVersion, start, blocks) => ({ flowId, flowVersion, start, blocks });
export const makeTraceEntry = (blockId, exit, reason, { ruleId = null, evidenceRefs = [] } = {}) => ({
  blockId, ruleId, exit, reason, evidenceRefs: [...evidenceRefs],
});
export const makeReviewRecord = (acknowledgedBy, inputRevision, packVersion, flowVersion) => ({
  acknowledgedBy, inputRevision, packVersion, flowVersion,
});
export const makeFinding = (ruleId, blockId, message, suggestedFix) => ({
  ruleId, blockId, message, suggestedFix,
});
export const makeEngineResult = ({
  packId, packVersion, flowId, flowVersion, inputRevision, facts, status, trace = [], review = null,
}) => ({ protocol, packId, packVersion, flowId, flowVersion, inputRevision, facts, status, trace, review });

/** Fixtures in number order (F1, F2, ..., F10), not text order. Fixture names start with "F<number>". */
export const sortFixtures = (fixtures) => {
  const n = (f) => Number(/^F(\d+)/.exec(f.name)?.[1] ?? Infinity);
  return [...fixtures].sort((a, b) => n(a) - n(b));
};
