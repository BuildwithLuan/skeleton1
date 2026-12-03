// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { listOutstanding, submit } from "../../apps/shared/resolve-missing-input.js";
import { renderResult, describeResult } from "../../apps/shared/result-view.js";
import * as claim from "../../apps/claim/case.js";
import * as dinner from "../../apps/dinner/case.js";

const json = (p) => JSON.parse(readFileSync(resolve(process.cwd(), p), "utf8"));
const claimFlow = json("flows/claim.flow.json");
const dinnerFlow = json("flows/dinner.flow.json");
const fx = (app, f) => json(`fixtures/${app}/${f}`);

describe("shared", () => {
  it("lists outstanding facts and rejects blank answers without changing the case", () => {
    const s = claim.startCase(claimFlow);
    expect(s.result.status).toBe("WAITING_INPUT");
    expect(listOutstanding(s.result, claimFlow).map((x) => x.factId)).toContain("dateOfLoss@accountA");
    const bad = submit(claimFlow, s.result, "dateOfLoss@accountA", "   ");
    expect(bad.ok).toBe(false);
    const good = submit(claimFlow, s.result, "dateOfLoss@accountA", "2025-03-01");
    expect(good.result.inputRevision).toBe(s.result.inputRevision + 1);
  });
  it("renders protocol, versions, status and trace reasons", () => {
    const s = claim.startCase(claimFlow);
    const d = describeResult(s.result);
    expect(d.versions).toMatch(/branch\/0\.1.*0\.1\.0/);
    const node = renderResult(s.result);
    expect(node.textContent).toContain("WAITING_INPUT");
    expect(node.querySelectorAll("li").length).toBe(s.result.trace.length);
  });
});

describe("claim", () => {
  it("F4 is READY with the checklist label; conflicting loss dates escalate with a handoff preview", () => {
    const f4 = fx("claim", "F4-other-dates-differ.json");
    const s = claim.startCase(claimFlow, f4.case.facts);
    expect(claim.statusLabel(s)).toBe("Investigation checklist ready");
    expect(claim.handoffPreview(s)).toBeNull();
    const c = claim.setAccountDate(s, "dateOfLoss", "accountB", { text: "2025-04-09", evidence: "synthetic-doc-B9" });
    const esc = { ...s, result: c.result };
    expect(esc.result.status).toBe("ESCALATED");
    const h = claim.handoffPreview(esc);
    expect(h.target).toBe("senior adjuster");
    expect(h.evidenceRefs).toContain("synthetic-doc-B9");
  });
  it("evidence drawer lists exactly the fact's refs; bad dates are rejected", () => {
    const s = claim.startCase(claimFlow, fx("claim", "F4-other-dates-differ.json").case.facts);
    expect(claim.evidenceFor(s.result, "roofPhoto")).toEqual(s.result.facts.roofPhoto.evidenceRefs);
    expect(claim.setAccountDate(s, "dateOfLoss", "accountA", { text: "2025-13-40" }).ok).toBe(false);
  });
  it("review is recorded, then revoked by any edit", () => {
    let s = claim.startCase(claimFlow, fx("claim", "F4-other-dates-differ.json").case.facts);
    s = { ...s, result: claim.acknowledgeResult(s, "Ghost Reviewer").result };
    expect(s.result.status).toBe("REVIEWED");
    s = { ...s, result: claim.setRoofPhoto(s, "").result };
    expect(s.result.status).toBe("WAITING_INPUT");
    expect(s.result.review).toBeNull();
  });
  it("wording avoids decision outputs", () => {
    expect(claim.NOT_A_DECISION + claim.READY_LABEL).not.toMatch(/eligib|coverage|payout|fraud|approve|deny/i);
  });
});

describe("dinner", () => {
  it("starts with allergies UNKNOWN and shows no candidate", () => {
    const s = dinner.startCase(dinnerFlow);
    expect(s.result.facts.allergies.tag).toBe("UNKNOWN");
    expect(dinner.candidateOf(s)).toBeNull();
  });
  it("candidate only for ABSENT allergies with a pantry; declared allergy escalates; UNKNOWN revokes", () => {
    let s = dinner.startCase(dinnerFlow);
    s = dinner.setPantry(s, "rice, beans, onion");
    expect(dinner.candidateOf(s)).toBeNull();
    s = dinner.setAllergy(s, "none").state;
    expect(s.result.status).toBe("READY");
    expect(dinner.candidateOf(s).name).toBe("Bean and rice bowl");
    s = dinner.setAllergy(s, "unknown").state;
    expect(s.result.status).toBe("WAITING_INPUT");
    expect(dinner.candidateOf(s)).toBeNull();
    s = dinner.setAllergy(s, "declared", "peanut").state;
    expect(s.result.status).toBe("ESCALATED");
    expect(dinner.candidateOf(s)).toBeNull();
    expect(dinner.handoffMessage(s)).toMatch(/human reviewer/);
    expect(dinner.setAllergy(s, "declared", " ").ok).toBe(false);
  });
  it("wording makes no food-safety assurance", () => {
    expect(dinner.NOTE + dinner.HANDOFF_MESSAGE).not.toMatch(/\bsafe|safety|allergy-free|guarantee/i);
  });
});

describe("cross-app revocation", () => {
  it("a complete case in each app loses READY and REVIEWED when a required fact becomes UNKNOWN", () => {
    const c = claim.startCase(claimFlow, fx("claim", "F4-other-dates-differ.json").case.facts);
    const rc = claim.setRoofPhoto({ ...c, result: claim.acknowledgeResult(c, "R").result }, "");
    expect(rc.result.status).toBe("WAITING_INPUT");
    const d = dinner.startCase(dinnerFlow, fx("dinner", "F7-allergies-absent.json").case.facts);
    expect(dinner.candidateOf(d)).not.toBeNull();
    const rd = dinner.setPantry(d, "");
    expect(rd.result.status).toBe("WAITING_INPUT");
    expect(dinner.candidateOf(rd)).toBeNull();
  });
});
