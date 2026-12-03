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
export const STATUS_VALUES = Object.freeze(Object.values(Status));

/** Fact tags. */
export const FactTag = Object.freeze({ KNOWN: "KNOWN", ABSENT: "ABSENT", UNKNOWN: "UNKNOWN" });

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

/** Lint rule ids. */
export const RULE_IDS = Object.freeze(["L1", "L2", "L3", "L4", "L5"]);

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

// Flow / Case / Fixture / Trace / Review / Finding / Result constructors
export const makeFlow = (flowId, flowVersion, start, blocks) => ({ flowId, flowVersion, start, blocks });
export const makeCase = (facts = {}, inputRevision = 0) => ({ facts, inputRevision });
export const makeFixture = (name, caseValue, flowId, expectedStatus) => ({
  name, case: caseValue, flowId, expectedStatus,
});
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
