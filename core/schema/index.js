// Flow schema validator. Pure, no I/O. Reports the FIRST invalid field path.
//
// Unwired exits: an exit may be `null` (UNWIRED). The schema accepts it so a
// half-built Flow can be represented; Lint (core/lint) is responsible for
// flagging it. Any other non-string exit value is a schema error.
//
// If.expression parsing: `core/expr` parse is the default hook, so a non-empty
// expression that does not parse is a schema error. `validateFlow(json,
// { parseExpression })` still accepts an override. Hook contract:
//   parseExpression(text) -> { ok: true } | { ok: false, error: { position?, message? } }
// A thrown exception from the hook is also treated as a parse failure.
// Empty/whitespace-only expressions are not parsed (Lint handles those).
import {
  BlockType,
  makeFlow,
  startBlock,
  askFact,
  ifBlock,
  conflictCheck,
  stopRequestInput,
  stopEscalate,
  stopReady,
} from "../model/index.js";
import { parse as parseExpressionText } from "../expr/parse.js";

/** Sentinel for an exit that is not wired to a target yet. */
export const UNWIRED = null;

/**
 * @typedef {{path:string, message:string}} SchemaError
 * @typedef {{ok:true, flow:import("../model/index.js").Flow}|{ok:false, error:SchemaError}} SchemaResult
 */

const fail = (path, message) => ({ ok: false, error: { path, message } });
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const isStr = (v) => typeof v === "string";
const isNonEmptyStr = (v) => typeof v === "string" && v.trim() !== "";
const join = (base, key) => `${base}.${key}`;

/** Exit names per block type. */
const EXIT_NAMES = Object.freeze({
  Start: ["next"],
  Ask_Fact: ["next"],
  If: ["yes", "no", "unknown"],
  Conflict_Check: ["agree", "conflict", "unknown"],
  Stop_Request_Input: [],
  Stop_Escalate: [],
  Stop_Ready: [],
});

function readExits(block, base, names) {
  const exitsPath = join(base, "exits");
  if (names.length === 0) {
    if (block.exits !== undefined) return { error: { path: exitsPath, message: "Stop blocks must not have exits" } };
    return { exits: {} };
  }
  if (!isObj(block.exits)) return { error: { path: exitsPath, message: "exits must be an object" } };
  for (const name of names) {
    const p = join(exitsPath, name);
    if (!(name in block.exits)) return { error: { path: p, message: `missing exit "${name}"` } };
    const v = block.exits[name];
    if (v !== UNWIRED && !isNonEmptyStr(v)) {
      return { error: { path: p, message: "exit must be a block id string or null (unwired)" } };
    }
  }
  for (const name of Object.keys(block.exits)) {
    if (!names.includes(name)) {
      return { error: { path: join(exitsPath, name), message: `unexpected exit "${name}"` } };
    }
  }
  return { exits: block.exits };
}

function validateBlock(block, base, parseExpression) {
  if (!isObj(block)) return fail(base, "block must be an object");
  const type = block.type;
  if (!isStr(type) || !Object.hasOwn(EXIT_NAMES, type)) {
    return fail(join(base, "type"), `unknown block type; expected one of ${Object.keys(BlockType).join(", ")}`);
  }
  const need = (key, ok, msg) => (ok(block[key]) ? null : fail(join(base, key), msg));
  let err = null;
  switch (type) {
    case "Ask_Fact":
      err =
        need("id", isNonEmptyStr, "id must be a non-empty string") ||
        need("prompt", isStr, "prompt must be a string") ||
        need("required", (v) => typeof v === "boolean", "required must be a boolean") ||
        need("absentAllowed", (v) => typeof v === "boolean", "absentAllowed must be a boolean");
      break;
    case "If":
      err = need("expression", isStr, "expression must be a string");
      if (!err && block.expression.trim() !== "" && parseExpression) {
        let res;
        try {
          res = parseExpression(block.expression);
        } catch (e) {
          res = { ok: false, error: { message: String(e && e.message ? e.message : e) } };
        }
        if (!res || res.ok !== true) {
          const pos = res && res.error && res.error.position !== undefined ? ` at position ${res.error.position}` : "";
          const msg = res && res.error && res.error.message ? `: ${res.error.message}` : "";
          err = fail(join(base, "expression"), `expression does not parse${pos}${msg}`);
        }
      }
      break;
    case "Conflict_Check":
      err =
        need("factId", isNonEmptyStr, "factId must be a non-empty string") ||
        need("sources", (v) => Array.isArray(v) && v.every(isStr), "sources must be an array of strings");
      break;
    case "Stop_Request_Input":
      err = need("missing", (v) => Array.isArray(v) && v.every(isStr), "missing must be an array of strings");
      break;
    case "Stop_Escalate":
      err = need("handoffTarget", isNonEmptyStr, "handoffTarget must be a non-empty string");
      break;
    default:
      break;
  }
  if (err) return err;

  const r = readExits(block, base, EXIT_NAMES[type]);
  if (r.error) return { ok: false, error: r.error };
  const e = r.exits;
  let out;
  switch (type) {
    case "Start": out = startBlock(e.next); break;
    case "Ask_Fact": out = askFact(block.id, block.prompt, e.next, { required: block.required, absentAllowed: block.absentAllowed }); break;
    case "If": out = ifBlock(block.expression, e.yes, e.no, e.unknown); break;
    case "Conflict_Check": out = conflictCheck(block.factId, block.sources, e.agree, e.conflict, e.unknown); break;
    case "Stop_Request_Input": out = stopRequestInput(block.missing); break;
    case "Stop_Escalate": out = stopEscalate(block.handoffTarget); break;
    default: out = stopReady();
  }
  return { ok: true, block: out };
}

/**
 * Validate unknown JSON as a Flow.
 * @param {unknown} json
 * @param {{parseExpression?: (text:string) => ({ok:true}|{ok:false,error?:{position?:number,message?:string}})}} [options]
 * @returns {SchemaResult}
 */
export function validateFlow(json, { parseExpression = parseExpressionText } = {}) {
  if (!isObj(json)) return fail("$", "flow must be an object");
  if (!isNonEmptyStr(json.flowId)) return fail("flowId", "flowId must be a non-empty string");
  if (!isNonEmptyStr(json.flowVersion)) return fail("flowVersion", "flowVersion must be a non-empty string");
  if (!isNonEmptyStr(json.start)) return fail("start", "start must be a block id string");
  if (!isObj(json.blocks)) return fail("blocks", "blocks must be an object");
  const blocks = Object.create(null); // no prototype: a block id such as `__proto__` is an ordinary key
  for (const id of Object.keys(json.blocks)) {
    const res = validateBlock(json.blocks[id], `blocks.${id}`, parseExpression);
    if (res.ok === false) return res;
    blocks[id] = res.block;
  }
  return { ok: true, flow: makeFlow(json.flowId, json.flowVersion, json.start, blocks) };
}
