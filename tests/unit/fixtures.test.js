import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { run } from "../../core/engine/index.js";

const root = new URL("../../", import.meta.url);
const readJson = (rel) => JSON.parse(readFileSync(new URL(rel, root), "utf8"));
const flows = { claim: readJson("flows/claim.flow.json"), dinner: readJson("flows/dinner.flow.json") };
const loadFixtures = () =>
  ["claim", "dinner"].flatMap((app) =>
    readdirSync(new URL(`fixtures/${app}/`, root))
      .filter((f) => f.endsWith(".json"))
      .sort()
      .map((f) => readJson(`fixtures/${app}/${f}`)),
  );

describe("fixtures F1-F7", () => {
  const fixtures = loadFixtures();
  it("includes the seven required fixtures", () => {
    expect(fixtures.map((f) => f.name.slice(0, 2))).toEqual(["F1", "F2", "F3", "F4", "F5", "F6", "F7"]);
  });
  it.each(fixtures.map((f) => [f.name, f]))("%s produces its expected status", (_n, fx) => {
    const r = run(flows[fx.flowId], fx.case.facts, { packId: "branchkit-demo", packVersion: "0.1.0", inputRevision: fx.case.inputRevision });
    expect(r.status).toBe(fx.expectedStatus);
    if (fx.expectedHandoffTarget) expect(r.trace.at(-1).reason).toContain(fx.expectedHandoffTarget);
    if (fx.flowId === "dinner") expect(r.status === "READY").toBe(fx.expectedCandidate);
  });
});
