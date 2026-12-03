import { describe, it, expect } from "vitest";
import { protocol, Status, known, absent, unknown, num, makeEngineResult, sortFixtures } from "../../core/model/index.js";

describe("core/model", () => {
  it("exports protocol and statuses", () => {
    expect(protocol).toBe("branch/0.1");
    expect(Object.values(Status).sort()).toEqual(["ESCALATED", "READY", "REVIEWED", "WAITING_INPUT"]);
  });
  it("builds facts as exactly one tag", () => {
    expect(known(num(1), ["e1"])).toEqual({ tag: "KNOWN", value: { kind: "number", value: 1 }, evidenceRefs: ["e1"] });
    expect(absent()).toEqual({ tag: "ABSENT", evidenceRefs: [] });
    expect(unknown()).toEqual({ tag: "UNKNOWN" });
  });
  it("builds EngineResult with protocol and null review", () => {
    const r = makeEngineResult({ packId: "p", packVersion: "1", flowId: "f", flowVersion: "1", inputRevision: 0, facts: {}, status: Status.READY });
    expect(r.protocol).toBe("branch/0.1");
    expect(r.review).toBeNull();
    expect(r.trace).toEqual([]);
  });
  it("sortFixtures orders by fixture number, not text", () => {
    const names = ["F10: c", "F8: a", "F9: b"].map((name) => ({ name }));
    expect(sortFixtures(names).map((f) => f.name)).toEqual(["F8: a", "F9: b", "F10: c"]);
  });
});
