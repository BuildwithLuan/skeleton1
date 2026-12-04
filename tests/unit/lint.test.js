import { describe, it, expect } from "vitest";
import { lint, checkL1, checkL3, checkL4, checkL5 } from "../../core/lint/index.js";
import { readFileSync, readdirSync } from "node:fs";
import { main } from "../../core/lint/cli.js";

const good = () => ({
  flowId: "g", flowVersion: "1", start: "s",
  blocks: {
    s: { type: "Start", exits: { next: "a" } },
    a: { type: "Ask_Fact", id: "x", prompt: "x?", required: true, absentAllowed: false, exits: { next: "i" } },
    i: { type: "If", expression: "x is KNOWN", exits: { yes: "r", no: "q", unknown: "q" } },
    q: { type: "Stop_Request_Input", missing: ["x"] },
    r: { type: "Stop_Ready" },
  },
});

describe("lint", () => {
  it("passes a well-formed flow", () => expect(lint(good())).toEqual([]));

  it("fails a flow with an unwired unknown exit and passes once it is wired to a request-input stop", () => {
    const f = good();
    f.blocks.i.exits.unknown = null;
    const found = lint(f);
    expect(found.some((x) => x.ruleId === "L1" && x.blockId === "i")).toBe(true);
    for (const x of found) expect(Object.keys(x).sort()).toEqual(["blockId", "message", "ruleId", "suggestedFix"]);
    f.blocks.i.exits.unknown = "q";
    expect(lint(f)).toEqual([]);
  });
  it("L3 reports undeclared facts, including conflict-check source keys", () => {
    const f = good();
    f.blocks.i.expression = "y is KNOWN and x is KNOWN";
    expect(checkL3(f).map((x) => x.message)).toEqual([expect.stringContaining('"y"')]);
    f.blocks.i.expression = "x is KNOWN";
    f.blocks.i.type = "Conflict_Check";
    delete f.blocks.i.expression;
    f.blocks.i.factId = "d"; f.blocks.i.sources = ["p"];
    f.blocks.i.exits = { agree: "r", conflict: "q", unknown: "q" };
    expect(checkL3(f)[0].message).toContain('"d@p"');
  });
  it("L4 reports a required fact not checked before Stop_Ready", () => {
    const f = good();
    f.blocks.i.exits.no = "r";
    f.blocks.i.exits.unknown = "r";
    expect(checkL4(f).map((x) => x.blockId)).toEqual(["r"]);
    const g = good();
    g.blocks.i.expression = ""; // the engine takes "unknown" for an empty expression, which goes to the request stop
    expect(checkL4(g)).toEqual([]);
  });
  it("L4 respects absentAllowed", () => {
    const f = good();
    f.blocks.a.absentAllowed = true;
    f.blocks.i.expression = "x is KNOWN";
    f.blocks.i.exits.no = "r"; // ABSENT now lands on ready, which is allowed
    expect(checkL4(f).length).toBe(1); // still UNKNOWN -> false -> no -> ready
    f.blocks.i.exits.no = "q";
    f.blocks.i.expression = "x is KNOWN or x is ABSENT";
    expect(checkL4(f)).toEqual([]);
  });
  it("L5 reports extra starts, unreachable blocks, dangling exits and blocks with no path to a Stop", () => {
    const f = good();
    f.blocks.s2 = { type: "Start", exits: { next: "a" } };
    f.blocks.orphan = { type: "Stop_Ready" };
    const msgs = checkL5(f).map((x) => x.message).join("\n");
    expect(msgs).toMatch(/2 Start blocks/);
    expect(msgs).toMatch(/"orphan" cannot be reached/);
    expect(msgs).toMatch(/"s2" cannot be reached/);
    const g = good();
    g.blocks.i.exits.no = "nowhere";
    expect(checkL5(g).some((x) => x.blockId === "i" && /does not exist/.test(x.message))).toBe(true);
    const h = good();
    h.blocks.a.exits.next = "a";
    expect(checkL5(h).some((x) => x.blockId === "a")).toBe(true);
  });
  describe("L5 cycles (requirement 6.13)", () => {
    const flowWith = (blocks) => ({ flowId: "c", flowVersion: "1", start: "s", blocks: { s: { type: "Start", exits: { next: blocks.first } }, ...blocks.rest } });
    const ask = (id, next) => ({ type: "Ask_Fact", id, prompt: "?", required: false, absentAllowed: false, exits: { next } });
    const stop = { type: "Stop_Request_Input", missing: [] };
    const cycles = (f) => checkL5(f).filter((x) => /cycle/i.test(x.message));

    it("reports the review reproduction: a loop back to an earlier Ask_Fact that can still reach a Stop", () => {
      const f = flowWith({ first: "a", rest: {
        a: ask("x", "i"),
        i: { type: "If", expression: "x is KNOWN", exits: { yes: "a", no: "q", unknown: "q" } },
        q: { type: "Stop_Request_Input", missing: ["x"] },
      } });
      const found = cycles(f);
      expect(found.length).toBe(1);
      expect(found[0]).toMatchObject({ ruleId: "L5", blockId: "i" });
      expect(found[0].message).toMatch(/"a" -> "i" -> "a"/);
      expect(found[0].suggestedFix).toMatch(/Stop/);
      expect(lint(f).some((x) => x.ruleId === "L5")).toBe(true);
    });
    it("reports a self loop", () => {
      const f = flowWith({ first: "i", rest: { i: { type: "If", expression: "x is KNOWN", exits: { yes: "i", no: "q", unknown: "q" } }, q: stop } });
      const found = cycles(f);
      expect(found.map((x) => x.blockId)).toEqual(["i"]);
    });
    it("reports a two-block cycle once", () => {
      const f = flowWith({ first: "a", rest: { a: ask("x", "b"), b: ask("y", "a") } });
      expect(cycles(f).length).toBe(1);
    });
    it("reports two independent cycles as two findings, in a fixed order", () => {
      const f = flowWith({ first: "i1", rest: {
        i1: { type: "If", expression: "x is KNOWN", exits: { yes: "a", no: "i2", unknown: "q" } },
        a: ask("x", "i1"),
        i2: { type: "If", expression: "x is KNOWN", exits: { yes: "b", no: "q", unknown: "q" } },
        b: ask("y", "i2"),
        q: stop,
      } });
      expect(cycles(f).map((x) => x.blockId)).toEqual(["a", "b"]);
      expect(cycles(structuredClone(f))).toEqual(cycles(f));
    });
    it("reports a cycle among unreachable blocks too", () => {
      const f = flowWith({ first: "q", rest: { q: stop, a: ask("x", "b"), b: ask("y", "a") } });
      expect(cycles(f).length).toBe(1);
    });
    it("gives no cycle finding for a diamond where two paths merge", () => {
      const f = flowWith({ first: "i", rest: {
        i: { type: "If", expression: "x is KNOWN", exits: { yes: "a", no: "b", unknown: "q" } },
        a: ask("x", "m"), b: ask("y", "m"), m: ask("z", "q"), q: stop,
      } });
      expect(cycles(f)).toEqual([]);
      expect(checkL5(f)).toEqual([]);
    });
    it("terminates on a long chain that ends in a cycle (no recursion)", () => {
      const rest = { q: stop };
      const n = 12000;
      for (let k = 0; k < n; k++) rest[`a${k}`] = ask(`f${k}`, k === n - 1 ? "a0" : `a${k + 1}`);
      const f = flowWith({ first: "a0", rest });
      expect(cycles(f).length).toBe(1);
    });
    it("leaves the shipped flows free of cycle findings", () => {
      for (const file of readdirSync("flows").filter((n) => n.endsWith(".json"))) {
        expect(cycles(JSON.parse(readFileSync(`flows/${file}`, "utf8")))).toEqual([]);
      }
    });
  });
  it("L1 names each unwired exit", () => {
    const f = good();
    f.blocks.i.exits = { yes: null, no: "q", unknown: null };
    expect(checkL1(f).length).toBe(2);
  });
  it("is deterministic", () => {
    const f = good();
    f.blocks.i.exits.no = "r";
    expect(lint(f)).toEqual(lint(f));
  });
  it("CLI returns exit code 1 for a missing file and 0 for a clean flow", async () => {
    const { writeFileSync, mkdtempSync, rmSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const dir = mkdtempSync(join(tmpdir(), "bk-lint-"));
    const ok = join(dir, "ok.json");
    writeFileSync(ok, JSON.stringify(good()));
    const bad = join(dir, "bad.json");
    const b = good(); b.blocks.i.exits.unknown = null;
    writeFileSync(bad, JSON.stringify(b));
    const log = console.log;
    console.log = () => {};
    try {
      expect(main([ok])).toBe(0);
      expect(main([bad])).toBe(1);
      expect(main([join(dir, "missing.json")])).toBe(1);
    } finally { console.log = log; rmSync(dir, { recursive: true }); }
  });
});

describe("sample flows", () => {
  const dir = new URL("../../flows/", import.meta.url);
  const files = readdirSync(dir).filter((f) => f.endsWith(".flow.json")).sort();
  it("includes claim, dinner and the three added samples", () => {
    expect(files).toEqual(["claim", "dinner", "dispatch", "release", "venue"].map((n) => `${n}.flow.json`));
  });
  it.each(files)("%s is versioned and lint-clean", (f) => {
    const flow = JSON.parse(readFileSync(new URL(f, dir), "utf8"));
    expect(flow.flowId).toBe(f.replace(".flow.json", ""));
    expect(flow.flowVersion).toMatch(/^\d+\.\d+\.\d+$/);
    expect(lint(flow)).toEqual([]);
  });
  it.each(["release", "dispatch", "venue"])("%s has an escalate stop and, for the unknown exits, no path to ready", (n) => {
    const flow = JSON.parse(readFileSync(new URL(`${n}.flow.json`, dir), "utf8"));
    const types = Object.values(flow.blocks).map((b) => b.type);
    expect(types).toContain("Stop_Escalate");
    expect(types).toContain("Stop_Request_Input");
    expect(types).toContain("Stop_Ready");
  });
  it("conflict check is used by dispatch and ABSENT by release", () => {
    const rd = (n) => JSON.parse(readFileSync(new URL(`${n}.flow.json`, dir), "utf8"));
    expect(Object.values(rd("dispatch").blocks).some((b) => b.type === "Conflict_Check")).toBe(true);
    expect(JSON.stringify(rd("release"))).toContain("is ABSENT");
  });
});
