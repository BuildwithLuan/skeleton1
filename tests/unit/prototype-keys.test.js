// Requirement 1.9: fact and block identifiers are ordinary keys, including names found on Object.prototype.
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { run } from "../../core/engine/index.js";
import { evaluate, parse } from "../../core/expr/index.js";
import { validateFlow } from "../../core/schema/index.js";
import { known, num, unknown, absent } from "../../core/model/index.js";

const ctx = { packId: "p", packVersion: "1", inputRevision: 0 };
const NAMES = ["constructor", "__proto__", "toString", "hasOwnProperty", "valueOf", "isPrototypeOf", "__defineGetter__"];

// Start -> Ask(id, required) -> If(<id> == 1) -> yes: Stop_Ready, no: Stop_Escalate, unknown: Stop_Request_Input
const flowFor = (id, { absentAllowed = false, expression } = {}) => ({
  flowId: "k", flowVersion: "1", start: "s",
  blocks: {
    s: { type: "Start", exits: { next: "a" } },
    a: { type: "Ask_Fact", id, prompt: "?", required: true, absentAllowed, exits: { next: "i" } },
    i: { type: "If", expression: expression ?? `${id} == 1`, exits: { yes: "ready", no: "esc", unknown: "req" } },
    ready: { type: "Stop_Ready" },
    esc: { type: "Stop_Escalate", handoffTarget: "human reviewer" },
    req: { type: "Stop_Request_Input", missing: [id] },
  },
});

describe("prototype-named identifiers are ordinary keys", () => {
  it("an If on `constructor` takes the unknown exit when the fact is missing, and the yes exit when it is KNOWN 1 (review reproduction 1)", () => {
    const f = flowFor("constructor");
    expect(run(f, {}, ctx).status).toBe("WAITING_INPUT");
    expect(run(f, { constructor: unknown() }, ctx).status).toBe("WAITING_INPUT");
    expect(run(f, { constructor: known(num(1), ["e"]) }, ctx).status).toBe("READY");
    expect(run(f, { constructor: known(num(2), ["e"]) }, ctx).status).toBe("ESCALATED");
  });

  it("a raw fact map with an own `__proto__` key is read as that fact, and a missing one is UNKNOWN (review reproduction 2)", () => {
    const f = flowFor("__proto__");
    const withFact = JSON.parse('{"__proto__": {"tag":"KNOWN","value":{"kind":"number","value":1},"evidenceRefs":["e"]}}');
    expect(Object.hasOwn(withFact, "__proto__")).toBe(true);
    const r = run(f, withFact, ctx);
    expect(r.status).toBe("READY");
    expect(Object.hasOwn(r.facts, "__proto__")).toBe(true);
    expect(r.facts.__proto__.tag).toBe("KNOWN");
    const unresolved = JSON.parse('{"__proto__": {"tag":"UNKNOWN"}}');
    expect(run(f, unresolved, ctx).status).toBe("WAITING_INPUT");
    expect(run(f, {}, ctx).status).toBe("WAITING_INPUT");
    const absentFact = JSON.parse('{"__proto__": {"tag":"ABSENT","evidenceRefs":[]}}');
    expect(run(f, absentFact, ctx).status).toBe("ESCALATED"); // ABSENT is not equal to 1
    expect(run(flowFor("__proto__", { absentAllowed: true, expression: "__proto__ is ABSENT" }), absentFact, ctx).status).toBe("READY");
  });

  it("toString, hasOwnProperty and valueOf behave like any other missing or present fact", () => {
    for (const id of ["toString", "hasOwnProperty", "valueOf"]) {
      const f = flowFor(id);
      expect(run(f, {}, ctx).status, id).toBe("WAITING_INPUT");
      expect(run(f, { [id]: known(num(1), ["e"]) }, ctx).status, id).toBe("READY");
      expect(run(f, { [id]: absent(["e"]) }, ctx).status, id).toBe("ESCALATED");
    }
  });

  it("evaluate ignores inherited properties of a plain facts object", () => {
    const inherited = Object.create({ x: known(num(1), []) });
    expect(evaluate(parse("x == 1").expr, inherited)).toBe("unknown");
    expect(evaluate(parse("x is KNOWN").expr, inherited)).toBe("false");
    expect(evaluate(parse("x is UNKNOWN").expr, inherited)).toBe("true");
    expect(evaluate(parse("constructor is UNKNOWN").expr, {})).toBe("true");
    expect(evaluate(parse("constructor == 1").expr, {})).toBe("unknown");
  });

  it("a block called `__proto__` or `constructor` is kept by schema validation and walked like any other block", () => {
    const raw = JSON.parse(`{
      "flowId": "b", "flowVersion": "1", "start": "s",
      "blocks": {
        "s": { "type": "Start", "exits": { "next": "__proto__" } },
        "__proto__": { "type": "Ask_Fact", "id": "x", "prompt": "?", "required": true, "absentAllowed": false, "exits": { "next": "constructor" } },
        "constructor": { "type": "Stop_Ready" }
      }
    }`);
    const v = validateFlow(raw);
    expect(v.ok).toBe(true);
    expect(Object.keys(v.flow.blocks)).toEqual(["s", "__proto__", "constructor"]);
    expect(run(raw, { x: known(num(1), ["e"]) }, ctx).status).toBe("READY");
    expect(run(raw, {}, ctx).status).toBe("WAITING_INPUT");
  });

  it("an exit that names a prototype property is a missing block, not a block (structure error)", () => {
    const f = flowFor("x");
    f.blocks.a.exits.next = "toString";
    expect(() => run(f, {}, ctx)).toThrow(/does not exist/);
  });

  // Property: run never throws for any fact identifier, and the status is fully decided by that fact's own state.
  it("run does not throw for any fact identifier and reads only own facts", () => {
    const arbId = fc.oneof(fc.constantFrom(...NAMES), fc.stringMatching(/^[A-Za-z_][A-Za-z0-9_]{0,6}$/).filter((s) => !["and", "or", "not", "is", "contains", "true", "false", "KNOWN", "ABSENT", "UNKNOWN"].includes(s)));
    fc.assert(fc.property(arbId, fc.constantFrom("missing", "unknown", "absent", "one", "two"), (id, state) => {
      const raw = JSON.parse("{}");
      const facts = { unknown: unknown(), absent: absent(["e"]), one: known(num(1), ["e"]), two: known(num(2), ["e"]) };
      // defineProperty makes `__proto__` an own data property, as JSON.parse would.
      if (state !== "missing") Object.defineProperty(raw, id, { value: facts[state], enumerable: true, configurable: true, writable: true });
      const expected = { missing: "WAITING_INPUT", unknown: "WAITING_INPUT", absent: "ESCALATED", one: "READY", two: "ESCALATED" }[state];
      expect(run(flowFor(id), raw, ctx).status).toBe(expected);
    }), { numRuns: 200 });
  });
});

describe("fact maps built by the editor and the shared resolver keep `__proto__` as an ordinary key", () => {
  it("parseFactLines keeps a `__proto__` line as an own fact and the map has no prototype", async () => {
    const { parseFactLines, testRun } = await import("../../editor/testrun/index.js");
    const r = parseFactLines("__proto__ = 1 | e");
    expect(r.ok).toBe(true);
    expect(Object.getPrototypeOf(r.facts)).toBe(null);
    expect(Object.hasOwn(r.facts, "__proto__")).toBe(true);
    expect(r.facts.__proto__.tag).toBe("KNOWN");
    // end to end: the fact reaches the engine, so the flow is READY rather than WAITING_INPUT
    expect(testRun(flowFor("__proto__"), "__proto__ = 1 | e").result.status).toBe("READY");
    expect(testRun(flowFor("__proto__"), "__proto__ = 2 | e").result.status).toBe("ESCALATED");
  });

  it("submit() answers a missing `__proto__` fact and the new fact map has the key as its own", async () => {
    const { submit } = await import("../../apps/shared/resolve-missing-input.js");
    const f = flowFor("__proto__", { expression: "__proto__ == 1" });
    const first = run(f, {}, ctx);
    expect(first.status).toBe("WAITING_INPUT");
    const r = submit(f, first, "__proto__", "1");
    expect(r.ok).toBe(true);
    expect(Object.hasOwn(r.result.facts, "__proto__")).toBe(true);
    expect(Object.getPrototypeOf(r.result.facts)).toBe(null);
    expect(r.result.status).toBe("ESCALATED"); // the answer is the string "1", not the number 1: a known value, not a missing one
  });
});
