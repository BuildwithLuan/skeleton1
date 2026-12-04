import { describe, it, expect } from "vitest";
import { run, acknowledge, applyEdit, FlowError, REVIEWED_LABEL } from "../../core/engine/index.js";
import { known, absent, unknown, str, date } from "../../core/model/index.js";

const flow = () => ({
  flowId: "t", flowVersion: "2", start: "s",
  blocks: {
    s: { type: "Start", exits: { next: "a" } },
    a: { type: "Ask_Fact", id: "x", prompt: "x?", required: true, absentAllowed: false, exits: { next: "c" } },
    c: { type: "Conflict_Check", factId: "d", sources: ["p", "q"], exits: { agree: "i", conflict: "e", unknown: "w" } },
    i: { type: "If", expression: "x is KNOWN", exits: { yes: "r", no: "w", unknown: "w" } },
    w: { type: "Stop_Request_Input", missing: ["x"] },
    e: { type: "Stop_Escalate", handoffTarget: "senior adjuster" },
    r: { type: "Stop_Ready" },
  },
});
const ctx = (extra = {}) => ({ packId: "pk", packVersion: "1", inputRevision: 0, ...extra });
const agreeing = { "d@p": known(date("2025-01-01"), ["e1"]), "d@q": known(date("2025-01-01"), ["e2"]) };

describe("run", () => {
  it("Start/Ask_Fact/Conflict_Check/If/Stop_Ready: READY with one trace entry per block", () => {
    const r = run(flow(), { ...agreeing, x: known(str("v"), ["ev"]) }, ctx());
    expect(r.status).toBe("READY");
    expect(r.protocol).toBe("branch/0.1");
    expect(r.trace.map((t) => t.blockId)).toEqual(["s", "a", "c", "i", "r"]);
    expect(r.trace.find((t) => t.blockId === "a").evidenceRefs).toEqual(["ev"]);
    expect(r.trace.find((t) => t.blockId === "c").evidenceRefs).toEqual(["e1", "e2"]);
    for (const t of r.trace) expect(t.reason).toBeTruthy();
    expect(r.flowVersion).toBe("2");
    expect(r.review).toBeNull();
  });
  it("Conflict_Check conflict reaches Stop_Escalate", () => {
    const r = run(flow(), { ...agreeing, "d@q": known(date("2025-02-02")), x: known(str("v")) }, ctx());
    expect(r.status).toBe("ESCALATED");
    expect(r.trace.at(-1).reason).toContain("senior adjuster");
  });
  it("Conflict_Check with an UNKNOWN or missing source takes unknown, never agree", () => {
    const r = run(flow(), { "d@p": known(date("2025-01-01")), x: known(str("v")) }, ctx());
    expect(r.status).toBe("WAITING_INPUT");
    expect(r.trace.find((t) => t.blockId === "c").exit).toBe("unknown");
  });
  it("Stop_Request_Input lists the missing fact ids", () => {
    const r = run(flow(), { ...agreeing, x: unknown() }, ctx());
    expect(r.status).toBe("WAITING_INPUT");
    expect(r.trace.at(-1).missing).toEqual(["x"]);
  });
  it("ABSENT satisfies only where absentAllowed", () => {
    const f = flow();
    f.blocks.a.absentAllowed = true;
    f.blocks.i.expression = "x is KNOWN or x is ABSENT";
    expect(run(f, { ...agreeing, x: absent() }, ctx()).status).toBe("READY");
    expect(run(flow(), { ...agreeing, x: absent() }, ctx()).status).toBe("WAITING_INPUT");
  });
  it("unknown If exit on a comparison over an UNKNOWN fact", () => {
    const f = flow();
    f.blocks.i.expression = "x == 3";
    const r = run(f, { ...agreeing, x: unknown() }, ctx());
    expect(r.trace.find((t) => t.blockId === "i").exit).toBe("unknown");
  });
  it("is deterministic", () => {
    const facts = { ...agreeing, x: known(str("v")) };
    expect(run(flow(), facts, ctx())).toEqual(run(flow(), facts, ctx()));
  });
  it("rejects a flow that fails schema validation and names the field", () => {
    const f = flow();
    f.blocks.i.expression = "x is";
    expect(() => run(f, {}, ctx())).toThrow(FlowError);
    try { run(f, {}, ctx()); } catch (e) { expect(e.kind).toBe("schema"); expect(e.path).toBe("blocks.i.expression"); }
  });
  it("still refuses to walk a flow that loops (defence in depth behind lint L5)", () => {
    const loop = {
      flowId: "c", flowVersion: "1", start: "s",
      blocks: {
        s: { type: "Start", exits: { next: "a" } },
        a: { type: "Ask_Fact", id: "x", prompt: "?", required: false, absentAllowed: false, exits: { next: "i" } },
        i: { type: "If", expression: "x is KNOWN", exits: { yes: "a", no: "q", unknown: "a" } },
        q: { type: "Stop_Request_Input", missing: [] },
      },
    };
    let err;
    try { run(loop, { x: known(str("v")) }, ctx()); } catch (e) { err = e; }
    expect(err).toBeInstanceOf(FlowError);
    expect(err.kind).toBe("structure");
  });
  it("fails closed on an unwired exit", () => {
    const f = flow();
    f.blocks.i.exits.no = null;
    expect(() => run(f, { ...agreeing, x: unknown() }, ctx())).toThrow(FlowError);
  });
  it("treats a malformed fact as UNKNOWN", () => {
    const r = run(flow(), { ...agreeing, x: { tag: "KNOWN" } }, ctx());
    expect(r.facts.x).toEqual({ tag: "UNKNOWN" });
  });
});

describe("acknowledge", () => {
  const ready = () => run(flow(), { ...agreeing, x: known(str("v")) }, ctx({ inputRevision: 4 }));
  it("turns READY into REVIEWED with the current versions", () => {
    const a = acknowledge(ready(), "ana");
    expect(a.ok).toBe(true);
    expect(a.result.status).toBe("REVIEWED");
    expect(a.result.review).toEqual({ acknowledgedBy: "ana", inputRevision: 4, packVersion: "1", flowVersion: "2" });
    expect(REVIEWED_LABEL).toMatch(/not a decision/);
  });
  it("rejects non-READY and empty acknowledger without changing the result", () => {
    const w = run(flow(), {}, ctx());
    expect(acknowledge(w, "ana").ok).toBe(false);
    const r = ready();
    const copy = structuredClone(r);
    expect(acknowledge(r, "  ").ok).toBe(false);
    expect(r).toEqual(copy);
  });
  it("a matching review survives re-run, a mismatching one is dropped", () => {
    const rev = acknowledge(ready(), "ana").result;
    const facts = { ...agreeing, x: known(str("v")) };
    const same = run(flow(), facts, ctx({ inputRevision: 4, review: rev.review }));
    expect(same.status).toBe("REVIEWED");
    expect(same.review).toEqual(rev.review);
    const other = run(flow(), facts, ctx({ inputRevision: 5, review: rev.review }));
    expect(other.status).toBe("READY");
    expect(other.review).toBeNull();
    const oldPack = run(flow(), facts, ctx({ inputRevision: 4, packVersion: "9", review: rev.review }));
    expect(oldPack.review).toBeNull();
  });
});

describe("applyEdit", () => {
  it("bumps inputRevision, clears review, revokes readiness, leaves prior untouched", () => {
    const f = flow();
    const ready = run(f, { ...agreeing, x: known(str("v")) }, ctx());
    const reviewed = acknowledge(ready, "ana").result;
    const snapshot = structuredClone(reviewed);
    const next = applyEdit(f, reviewed, "x", unknown());
    expect(next.inputRevision).toBe(1);
    expect(next.review).toBeNull();
    expect(next.status).toBe("WAITING_INPUT");
    expect(reviewed).toEqual(snapshot);
  });
  it("throws and leaves the prior result when the flow is invalid", () => {
    const ready = run(flow(), { ...agreeing, x: known(str("v")) }, ctx());
    const bad = flow();
    delete bad.blocks.w;
    expect(() => applyEdit(bad, ready, "x", unknown())).toThrow(FlowError);
    expect(ready.inputRevision).toBe(0);
  });
});

describe("fail-closed backstop at Stop_Ready", () => {
  const leaky = () => ({
    flowId: "leaky", flowVersion: "1", start: "s",
    blocks: {
      s: { type: "Start", exits: { next: "a" } },
      a: { type: "Ask_Fact", id: "x", prompt: "x?", required: true, absentAllowed: false, exits: { next: "r" } },
      r: { type: "Stop_Ready" },
    },
  });
  it("never reports READY for a flow that skips the check of a required UNKNOWN fact", () => {
    const r = run(leaky(), {}, ctx());
    expect(r.status).toBe("WAITING_INPUT");
    expect(r.trace.at(-1).missing).toEqual(["x"]);
    expect(r.trace.at(-1).reason).toContain("ready withheld");
  });
  it("withholds READY for ABSENT when absent is not allowed, and a matching review does not make it REVIEWED", () => {
    const review = { acknowledgedBy: "r", inputRevision: 0, packVersion: "1", flowVersion: "1" };
    const r = run(leaky(), { x: absent(["e"]) }, ctx({ review }));
    expect(r.status).toBe("WAITING_INPUT");
    expect(r.review).toBeNull();
  });
  it("still reaches READY when the required fact is KNOWN", () => {
    expect(run(leaky(), { x: known(str("v"), ["e"]) }, ctx()).status).toBe("READY");
  });
});
