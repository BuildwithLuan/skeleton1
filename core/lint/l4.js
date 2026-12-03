// L4: every required fact is checked before Stop_Ready.
//
// Method: for each required fact f and each state in which it is unresolved
// (UNKNOWN; ABSENT when absentAllowed is false), explore the flow with f fixed
// and everything else free. A Stop_Ready reachable under that assumption means
// some path to Stop_Ready does not check f. Per block the possible exits are an
// over-approximation: terms on f are evaluated exactly, terms on other facts
// range over every value they can take (state terms: true/false; comparison and
// contains terms: true/false/unknown), combined with the Kleene tables.
import { makeFinding } from "../model/index.js";
import { parse, evaluate, kleeneAnd, kleeneOr, kleeneNot } from "../expr/index.js";
import { conflictKey } from "../engine/run.js";
import { blockIds, rootOf, EXIT_ORDER } from "./graph.js";

const T = "true", F = "false", U = "unknown";
const pairs = (a, b, fn) => [...new Set(a.flatMap((x) => b.map((y) => fn(x, y))))];

function possible(e, f, fact) {
  switch (e.type) {
    case "And": return pairs(possible(e.left, f, fact), possible(e.right, f, fact), kleeneAnd);
    case "Or": return pairs(possible(e.left, f, fact), possible(e.right, f, fact), kleeneOr);
    case "Not": return [...new Set(possible(e.operand, f, fact).map(kleeneNot))];
    default:
      if (e.factId === f) return [evaluate(e, { [f]: fact })];
      return e.type === "IsState" ? [T, F] : [T, F, U];
  }
}

function possibleExits(block, f, fact) {
  if (block.type === "If") {
    const p = block.expression.trim() === "" ? null : parse(block.expression);
    if (!p || !p.ok) return p ? EXIT_ORDER.If : ["unknown"];
    const ts = possible(p.expr, f, fact);
    return [ts.includes(T) && "yes", ts.includes(F) && "no", ts.includes(U) && "unknown"].filter(Boolean);
  }
  const keys = block.sources.map((s) => conflictKey(block.factId, s));
  if (keys.length === 0 || keys.includes(f)) return ["unknown"]; // f unresolved is never KNOWN
  return EXIT_ORDER.Conflict_Check;
}

function readyReachable(flow, root, f, fact) {
  const found = [];
  const seen = Object.create(null);
  const stack = [root];
  while (stack.length) {
    const id = stack.pop();
    if (seen[id] || !Object.hasOwn(flow.blocks, id)) continue;
    seen[id] = true;
    const b = flow.blocks[id];
    if (b.type === "Stop_Ready") { found.push(id); continue; }
    let exits;
    if (b.type === "If" || b.type === "Conflict_Check") exits = possibleExits(b, f, fact);
    else exits = EXIT_ORDER[b.type] ?? [];
    for (const n of [...exits].reverse()) if (typeof b.exits[n] === "string") stack.push(b.exits[n]);
  }
  return found.sort((a, b) => blockIds(flow).indexOf(a) - blockIds(flow).indexOf(b));
}

export function checkL4(flow) {
  const root = rootOf(flow);
  if (!root) return [];
  const out = [];
  for (const askId of blockIds(flow)) {
    const a = flow.blocks[askId];
    if (a.type !== "Ask_Fact" || !a.required) continue;
    const states = [["UNKNOWN", { tag: "UNKNOWN" }]];
    if (!a.absentAllowed) states.push(["ABSENT", { tag: "ABSENT", evidenceRefs: [] }]);
    const reported = [];
    for (const [name, fact] of states) {
      for (const r of readyReachable(flow, root, a.id, fact)) {
        if (reported.includes(r)) continue;
        reported.push(r);
        out.push(makeFinding("L4", r,
          `Required fact "${a.id}" (declared in "${askId}") is not checked on every path to Stop: Ready "${r}"; it can still be ${name} there.`,
          `Add an If block on "${a.id}" before "${r}" whose "no" and "unknown" exits go to a Stop: Request input block naming "${a.id}".`));
      }
    }
  }
  return out;
}
