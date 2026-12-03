import { describe, it, expect } from "vitest";
import { validateFlow, UNWIRED } from "../../core/schema/index.js";

const good = () => ({
  flowId: "f",
  flowVersion: "1",
  start: "s",
  blocks: {
    s: { type: "Start", exits: { next: "a" } },
    a: { type: "Ask_Fact", id: "x", prompt: "?", required: true, absentAllowed: false, exits: { next: "i" } },
    i: { type: "If", expression: "x is KNOWN", exits: { yes: "c", no: "e", unknown: "q" } },
    c: { type: "Conflict_Check", factId: "x", sources: ["a", "b"], exits: { agree: "r", conflict: "e", unknown: "q" } },
    q: { type: "Stop_Request_Input", missing: ["x"] },
    e: { type: "Stop_Escalate", handoffTarget: "adjuster" },
    r: { type: "Stop_Ready" },
  },
});

const errPath = (json, opts) => {
  const r = validateFlow(json, opts);
  expect(r.ok).toBe(false);
  return r.error.path;
};

describe("validateFlow", () => {
  it("accepts a valid flow and returns it", () => {
    const j = good();
    const r = validateFlow(j);
    expect(r.ok).toBe(true);
    expect(r.flow).toEqual(j);
  });

  it("rejects non-objects", () => {
    expect(errPath(null)).toBe("$");
    expect(errPath([])).toBe("$");
  });

  it("names top-level invalid fields", () => {
    const j = good();
    delete j.flowVersion;
    expect(errPath(j)).toBe("flowVersion");
  });

  it("rejects unknown block type", () => {
    const j = good();
    j.blocks.s.type = "Nope";
    expect(errPath(j)).toBe("blocks.s.type");
  });

  it("rejects missing exit with its path", () => {
    const j = good();
    delete j.blocks.i.exits.unknown;
    expect(errPath(j)).toBe("blocks.i.exits.unknown");
  });

  it("rejects wrong exit names for Conflict_Check", () => {
    const j = good();
    j.blocks.c.exits = { yes: "r", no: "e", unknown: "q" };
    expect(errPath(j)).toBe("blocks.c.exits.agree");
  });

  it("rejects exits on Stop blocks", () => {
    const j = good();
    j.blocks.r.exits = { next: "s" };
    expect(errPath(j)).toBe("blocks.r.exits");
  });

  it("requires handoffTarget on Stop_Escalate", () => {
    const j = good();
    delete j.blocks.e.handoffTarget;
    expect(errPath(j)).toBe("blocks.e.handoffTarget");
  });

  it("accepts null (unwired) exits but rejects other non-strings", () => {
    const j = good();
    j.blocks.s.exits.next = UNWIRED;
    expect(validateFlow(j).ok).toBe(true);
    j.blocks.s.exits.next = 3;
    expect(errPath(j)).toBe("blocks.s.exits.next");
  });

  it("uses the injected expression parser for non-empty expressions", () => {
    const bad = () => ({ ok: false, error: { position: 4, message: "bad token" } });
    const j = good();
    const r = validateFlow(j, { parseExpression: bad });
    expect(r.ok).toBe(false);
    expect(r.error.path).toBe("blocks.i.expression");
    expect(r.error.message).toContain("position 4");
    j.blocks.i.expression = "  ";
    expect(validateFlow(j, { parseExpression: bad }).ok).toBe(true);
    const throwing = () => { throw new Error("boom"); };
    j.blocks.i.expression = "x";
    expect(errPath(j, { parseExpression: throwing })).toBe("blocks.i.expression");
  });
});
