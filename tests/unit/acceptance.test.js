import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { run, applyEdit, acknowledge } from "../../core/engine/index.js";
import { known, absent, unknown, date, str } from "../../core/model/index.js";

const readJson = (rel) => JSON.parse(readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8"));
const claim = readJson("flows/claim.flow.json");
const dinner = readJson("flows/dinner.flow.json");
const ctx = { packId: "branchkit-demo", packVersion: "0.1.0", inputRevision: 0 };
const fx = (rel) => readJson(rel).case.facts;
const F4 = () => fx("fixtures/claim/F4-other-dates-differ.json");
const F7 = () => fx("fixtures/dinner/F7-allergies-absent.json");

describe("claim acceptance", () => {
  it("missing loss date -> WAITING_INPUT naming the date of loss", () => {
    const r = run(claim, { ...F4(), "dateOfLoss@accountA": unknown() }, ctx);
    expect(r.status).toBe("WAITING_INPUT");
    expect(r.trace.at(-1).missing).toEqual(["dateOfLoss@accountA"]);
  });
  it("conflicting loss dates -> ESCALATED to the senior adjuster", () => {
    const r = run(claim, { ...F4(), "dateOfLoss@accountB": known(date("2025-04-04"), ["synthetic-doc-B1"]) }, ctx);
    expect(r.status).toBe("ESCALATED");
    expect(r.trace.at(-1).reason).toContain("senior adjuster");
  });
  it("differing inspection or reporting dates alone do not escalate", () => {
    const f = { ...F4(), "inspectionDate@accountB": known(date("2030-01-01")), "reportingDate@accountB": known(date("2031-01-01")) };
    expect(run(claim, f, ctx).status).toBe("READY");
  });
  it("escalation takes precedence over WAITING_INPUT (conflict plus unknown roof photo)", () => {
    const f = { ...F4(), roofPhoto: unknown(), "dateOfLoss@accountB": known(date("2025-04-04")) };
    expect(run(claim, f, ctx).status).toBe("ESCALATED");
  });
  it("loss date UNKNOWN and roof photo UNKNOWN is WAITING_INPUT, not READY", () => {
    expect(run(claim, {}, ctx).status).toBe("WAITING_INPUT");
  });
  it("an ABSENT roof photo (not allowed) keeps WAITING_INPUT", () => {
    expect(run(claim, { ...F4(), roofPhoto: absent() }, ctx).status).toBe("WAITING_INPUT");
  });
});

describe("dinner acceptance", () => {
  it("unknown allergies -> WAITING_INPUT, no candidate", () => {
    const r = run(dinner, { ...F7(), allergies: unknown() }, ctx);
    expect(r.status).toBe("WAITING_INPUT");
    expect(r.status).not.toBe("READY");
  });
  it("declared allergy -> ESCALATED to human reviewer even when the pantry is missing", () => {
    const r = run(dinner, { ...F7(), allergies: known(str("peanut")), pantry: unknown() }, ctx);
    expect(r.status).toBe("ESCALATED");
    expect(r.trace.at(-1).reason).toContain("human reviewer");
  });
  it("ABSENT allergies with complete facts -> READY", () => {
    expect(run(dinner, F7(), ctx).status).toBe("READY");
  });
  it("ABSENT allergies with missing pantry -> WAITING_INPUT", () => {
    expect(run(dinner, { ...F7(), pantry: unknown() }, ctx).status).toBe("WAITING_INPUT");
  });
});

describe("revocation and contract", () => {
  it("setting a required fact to UNKNOWN revokes READY and REVIEWED in both flows", () => {
    for (const [flow, facts, id] of [[claim, F4(), "roofPhoto"], [dinner, F7(), "allergies"]]) {
      const ready = run(flow, facts, ctx);
      expect(ready.status).toBe("READY");
      const reviewed = acknowledge(ready, "reviewer").result;
      expect(reviewed.status).toBe("REVIEWED");
      const after = applyEdit(flow, reviewed, id, unknown());
      expect(after.status).toBe("WAITING_INPUT");
      expect(after.review).toBeNull();
      expect(after.inputRevision).toBe(1);
    }
  });
  it("trace entries carry evidence and reason; result records protocol and versions", () => {
    const r = run(claim, F4(), ctx);
    expect(r.protocol).toBe("branch/0.1");
    expect(r.packVersion).toBe("0.1.0");
    expect(r.flowVersion).toBe("0.1.0");
    for (const t of r.trace) {
      expect(t.reason).toBeTruthy();
      expect(Array.isArray(t.evidenceRefs)).toBe(true);
    }
    const loss = r.trace.find((t) => t.blockId === "checkLoss");
    expect(loss.evidenceRefs).toEqual(["synthetic-doc-A1", "synthetic-doc-B1"]);
  });
});
