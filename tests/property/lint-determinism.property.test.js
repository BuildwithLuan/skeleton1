// Feature: branchkit, Property 22: Lint determinism and exit code correspondence
import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import fc from "fast-check";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { lint } from "../../core/lint/index.js";
import { validateFlow } from "../../core/schema/index.js";
import { main } from "../../core/lint/cli.js";
import { arbitraryAnyFlow } from "./arbitraries/flow.js";

const arbitrarySchemaValidFlow = arbitraryAnyFlow.filter((f) => validateFlow(f).ok);

let dir;
beforeAll(() => { dir = mkdtempSync(join(tmpdir(), "branchkit-p22-")); });
afterAll(() => { rmSync(dir, { recursive: true, force: true }); });

describe("Property 22: lint determinism and exit codes", () => {
  it("lint returns the same findings in the same order every time, even on a deep copy", () => {
    fc.assert(fc.property(arbitrarySchemaValidFlow, (flow) => {
      const a = lint(flow);
      expect(lint(flow)).toEqual(a);
      expect(lint(structuredClone(flow))).toEqual(a);
      expect(JSON.stringify(lint(flow))).toBe(JSON.stringify(a));
    }), { numRuns: 300 });
  });

  it("the CLI exits non-zero if and only if lint reports at least one finding", () => {
    let n = 0;
    fc.assert(fc.property(arbitrarySchemaValidFlow, (flow) => {
      const file = join(dir, `flow-${n++}.json`);
      writeFileSync(file, JSON.stringify(flow));
      const log = vi.spyOn(console, "log").mockImplementation(() => {});
      let code, printed;
      try {
        code = main([file]);
        printed = log.mock.calls.map((c) => c[0]).join("\n");
      } finally { log.mockRestore(); }
      const findings = lint(flow);
      const report = JSON.parse(printed);
      expect(report.findingCount).toBe(findings.length);
      expect(report.files[0].findings).toEqual(findings);
      expect(code).toBe(findings.length > 0 ? 1 : 0);
      expect(code === 0).toBe(findings.length === 0);
    }), { numRuns: 80 });
  });

  it("a mix of files exits 0 only when every file is clean, and a schema failure exits non-zero", () => {
    const clean = join(dir, "clean.json");
    writeFileSync(clean, JSON.stringify({ flowId: "c", flowVersion: "1", start: "s", blocks: { s: { type: "Start", exits: { next: "r" } }, r: { type: "Stop_Request_Input", missing: [] } } }));
    const broken = join(dir, "broken.json");
    writeFileSync(broken, "{ not json");
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    try {
      expect(main([clean])).toBe(0);
      expect(main([clean, broken])).toBe(1);
    } finally { log.mockRestore(); }
  });
});
