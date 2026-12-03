import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { run } from "../../core/engine/index.js";

const root = new URL("../../", import.meta.url);
const readJson = (rel) => JSON.parse(readFileSync(new URL(rel, root), "utf8"));
const apps = ["claim", "dinner", "release", "dispatch", "venue"];
const flows = Object.fromEntries(apps.map((a) => [a, readJson(`flows/${a}.flow.json`)]));
const loadFixtures = () =>
  apps.flatMap((app) =>
    readdirSync(new URL(`fixtures/${app}/`, root))
      .filter((f) => f.endsWith(".json"))
      .sort()
      .map((f) => readJson(`fixtures/${app}/${f}`)),
  );

describe("fixtures F1-F16", () => {
  const fixtures = loadFixtures();
  it("includes fixtures F1 to F16, each once", () => {
    const nums = fixtures.map((f) => Number(f.name.split(":")[0].slice(1))).sort((a, b) => a - b);
    expect(nums).toEqual(Array.from({ length: 16 }, (_, i) => i + 1));
  });
  it.each(["release", "dispatch", "venue"])("%s has one WAITING_INPUT, one ESCALATED and one READY fixture", (app) => {
    const got = fixtures.filter((f) => f.flowId === app).map((f) => f.expectedStatus).sort();
    expect(got).toEqual(["ESCALATED", "READY", "WAITING_INPUT"]);
  });
  it("every fixture's flowId names a known flow", () => {
    for (const f of fixtures) expect(Object.keys(flows)).toContain(f.flowId);
  });
  it.each(fixtures.map((f) => [f.name, f]))("%s produces its expected status", (_n, fx) => {
    const r = run(flows[fx.flowId], fx.case.facts, { packId: "branchkit-demo", packVersion: "0.1.0", inputRevision: fx.case.inputRevision });
    expect(r.status).toBe(fx.expectedStatus);
    if (fx.expectedHandoffTarget) expect(r.trace.at(-1).reason).toContain(fx.expectedHandoffTarget);
    if (fx.flowId === "dinner") expect(r.status === "READY").toBe(fx.expectedCandidate);
  });
});
