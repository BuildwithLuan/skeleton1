// Flow, fact and context arbitraries for the engine and lint property tests (Properties 3 and 22).
// Flows are acyclic: Start -> Ask_Fact chain -> decision blocks d0..d(n-1), where each decision routes
// only to a later decision or to one of three Stop blocks.
import fc from "fast-check";
import { print, and, or, not, isState, compare } from "../../../core/expr/index.js";
import { known, absent, unknown, num } from "../../../core/model/index.js";
import { lint } from "../../../core/lint/index.js";

export const FACTS = ["f0", "f1", "f2", "f3"];

const arbTerm = fc.oneof(
  fc.tuple(fc.constantFrom(...FACTS), fc.constantFrom("KNOWN", "ABSENT", "UNKNOWN")).map(([f, s]) => isState(f, s)),
  fc.tuple(fc.constantFrom(...FACTS), fc.constantFrom("==", "!=", "<", ">="), fc.integer({ min: 0, max: 3 })).map(([f, op, n]) => compare(f, op, num(n))),
);
const arbExpr = fc.letrec((tie) => ({
  e: fc.oneof({ depthSize: "small", maxDepth: 2 }, arbTerm, tie("e").map(not), fc.tuple(tie("e"), tie("e")).map(([a, b]) => and(a, b)), fc.tuple(tie("e"), tie("e")).map(([a, b]) => or(a, b))),
})).e;

const arbSpec = fc.record({
  decls: fc.array(fc.record({ declared: fc.boolean(), required: fc.boolean(), absentAllowed: fc.boolean() }), { minLength: FACTS.length, maxLength: FACTS.length }),
  exprs: fc.array(arbExpr, { minLength: 1, maxLength: 5 }),
  exits: fc.array(fc.tuple(fc.nat(50), fc.nat(50), fc.nat(50)), { minLength: 5, maxLength: 5 }),
  kinds: fc.array(fc.boolean(), { minLength: 5, maxLength: 5 }),
  orphan: fc.boolean(),
});

/** @param {{leaky:boolean}} opts leaky: unknown exits and facts may be wired so that lint reports findings. */
function build({ decls, exprs, exits, kinds, orphan }, leaky) {
  const asked = FACTS.filter((_, i) => leaky ? decls[i].declared : true);
  const blocks = { s: { type: "Start", exits: { next: asked.length ? "a0" : "d0" } } };
  asked.forEach((f, i) => {
    const i0 = FACTS.indexOf(f);
    blocks[`a${i}`] = { type: "Ask_Fact", id: f, prompt: `${f}?`, required: decls[i0].required, absentAllowed: decls[i0].absentAllowed, exits: { next: i < asked.length - 1 ? `a${i + 1}` : "d0" } };
  });
  blocks.req = { type: "Stop_Request_Input", missing: [...FACTS] };
  blocks.esc = { type: "Stop_Escalate", handoffTarget: "human reviewer" };
  blocks.ready = { type: "Stop_Ready" };
  if (leaky && orphan) blocks.orphan = { type: "Stop_Ready" };
  const n = exprs.length;
  for (let i = 0; i < n; i++) {
    const opts = [...Array.from({ length: n - i - 1 }, (_, k) => `d${i + 1 + k}`), "req", "esc", "ready"];
    const [y, no, u] = exits[i];
    const unknownExit = leaky ? opts[u % opts.length] : "req";
    blocks[`d${i}`] = kinds[i]
      ? { type: "If", expression: print(exprs[i]), exits: { yes: opts[y % opts.length], no: opts[no % opts.length], unknown: unknownExit } }
      : { type: "Conflict_Check", factId: "f0", sources: ["a", "b"], exits: { agree: opts[y % opts.length], conflict: opts[no % opts.length], unknown: unknownExit } };
  }
  return { flowId: "rand", flowVersion: "1", start: "s", blocks };
}

/** Flows that pass lint (no findings). */
export const arbitraryCleanFlow = arbSpec.map((s) => build(s, false)).filter((f) => lint(f).length === 0);

/** Flows that may or may not have findings (leaking unknown exits, undeclared facts, unreachable blocks). */
export const arbitraryAnyFlow = arbSpec.map((s) => build(s, true));

export const arbitraryFact = fc.oneof(
  fc.constant(unknown()),
  fc.array(fc.constantFrom("e1", "e2"), { maxLength: 2 }).map((r) => absent(r)),
  fc.tuple(fc.integer({ min: 0, max: 3 }), fc.array(fc.constantFrom("e1", "e2"), { maxLength: 2 })).map(([n, r]) => known(num(n), r)),
);
export const arbitraryFacts = fc.dictionary(fc.constantFrom(...FACTS, "f0@a", "f0@b"), arbitraryFact);

/** Engine context; the review record matches the current revision and versions only sometimes. */
export const arbitraryContext = fc
  .tuple(fc.nat(5), fc.constantFrom("none", "match", "stale"))
  .map(([rev, mode]) => ({
    packId: "p",
    packVersion: "1",
    inputRevision: rev,
    review: mode === "none" ? null : { acknowledgedBy: "r", inputRevision: mode === "match" ? rev : rev + 1, packVersion: "1", flowVersion: "1" },
  }));
