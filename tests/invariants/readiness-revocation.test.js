// Feature: branchkit, Property 7: The central readiness-revocation invariant
// For random Flows that pass Lint, random facts and random edit sequences, the engine
// never reports READY or REVIEWED while a required fact is unresolved.
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { lint } from "../../core/lint/index.js";
import { run, applyEdit, acknowledge } from "../../core/engine/index.js";
import { print, and, or, not, isState, compare } from "../../core/expr/index.js";
import { known, absent, unknown, num } from "../../core/model/index.js";

const FACTS = ["f0", "f1", "f2"];
const arbTerm = fc.oneof(
  fc.tuple(fc.constantFrom(...FACTS), fc.constantFrom("KNOWN", "ABSENT", "UNKNOWN")).map(([f, s]) => isState(f, s)),
  fc.tuple(fc.constantFrom(...FACTS), fc.constantFrom("==", "!=", "<", ">="), fc.integer({ min: 0, max: 3 })).map(([f, op, n]) => compare(f, op, num(n))),
);
const arbExpr = fc.letrec((tie) => ({
  e: fc.oneof({ depthSize: "small", maxDepth: 2 }, arbTerm, tie("e").map(not), fc.tuple(tie("e"), tie("e")).map(([a, b]) => and(a, b)), fc.tuple(tie("e"), tie("e")).map(([a, b]) => or(a, b))),
})).e;

const arbFlow = fc
  .record({
    decls: fc.array(fc.record({ required: fc.boolean(), absentAllowed: fc.boolean() }), { minLength: 3, maxLength: 3 }),
    exprs: fc.array(arbExpr, { minLength: 1, maxLength: 5 }),
    exits: fc.array(fc.tuple(fc.nat(50), fc.nat(50)), { minLength: 5, maxLength: 5 }),
    kinds: fc.array(fc.boolean(), { minLength: 5, maxLength: 5 }),
  })
  .map(({ decls, exprs, exits, kinds }) => {
    const n = exprs.length;
    const blocks = { s: { type: "Start", exits: { next: "a0" } } };
    FACTS.forEach((f, i) => {
      blocks[`a${i}`] = { type: "Ask_Fact", id: f, prompt: `${f}?`, ...decls[i], exits: { next: i < 2 ? `a${i + 1}` : "d0" } };
    });
    blocks.req = { type: "Stop_Request_Input", missing: [...FACTS] };
    blocks.esc = { type: "Stop_Escalate", handoffTarget: "human reviewer" };
    blocks.ready = { type: "Stop_Ready" };
    for (let i = 0; i < n; i++) {
      const opts = [...Array.from({ length: n - i - 1 }, (_, k) => `d${i + 1 + k}`), "req", "esc", "ready"];
      const [y, no] = exits[i];
      blocks[`d${i}`] = kinds[i]
        ? { type: "If", expression: print(exprs[i]), exits: { yes: opts[y % opts.length], no: opts[no % opts.length], unknown: "req" } }
        : { type: "Conflict_Check", factId: "f0", sources: [], exits: { agree: opts[y % opts.length], conflict: opts[no % opts.length], unknown: "req" } };
    }
    return { flowId: "rand", flowVersion: "1", start: "s", blocks };
  })
  .filter((f) => lint(f).length === 0);

const arbFact = fc.oneof(
  fc.constant(unknown()),
  fc.constant(absent(["e"])),
  fc.integer({ min: 0, max: 3 }).map((n) => known(num(n), ["e"])),
);
const arbEdit = fc.tuple(fc.constantFrom(...FACTS), arbFact);

const unresolved = (flow, facts) =>
  Object.values(flow.blocks).some((b) => {
    if (b.type !== "Ask_Fact" || !b.required) return false;
    const f = facts[b.id] ?? unknown();
    return !(f.tag === "KNOWN" || (f.tag === "ABSENT" && b.absentAllowed));
  });

describe("readiness-revocation invariant", () => {
  it("never READY or REVIEWED while a required fact is unresolved", () => {
    let readySeen = 0, withheld = 0;
    fc.assert(
      fc.property(
        arbFlow,
        fc.dictionary(fc.constantFrom(...FACTS), arbFact),
        fc.array(arbEdit, { maxLength: 8 }),
        (flow, initial, edits) => {
          let result = run(flow, initial, { packId: "p", packVersion: "1", inputRevision: 0 });
          const check = (r, label) => {
            const bad = r.status === "READY" || r.status === "REVIEWED";
            if (unresolved(flow, r.facts)) {
              expect(bad, `${label}: ${r.status}`).toBe(false);
              withheld++;
            }
            if (bad) readySeen++;
          };
          check(result, "initial");
          for (const [id, fact] of edits) {
            const ack = acknowledge(result, "reviewer");
            if (ack.ok) check(ack.result, "reviewed");
            const before = result.inputRevision;
            result = applyEdit(flow, ack.ok ? ack.result : result, id, fact);
            expect(result.inputRevision).toBe(before + 1);
            expect(result.review).toBeNull();
            check(result, `edit ${id}`);
          }
        },
      ),
      { numRuns: 1000 },
    );
    expect(readySeen).toBeGreaterThan(0); // the generator does reach READY, so the check is not vacuous
    expect(withheld).toBeGreaterThan(0);
  }, 30000);
});
