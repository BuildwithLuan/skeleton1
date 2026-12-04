// Requirement 10.6: one calendar-date check shared by the parser, the claim app, Resolve_Missing_Input and the editor Test_Run.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { isIsoDate } from "../../core/model/index.js";
import { parse } from "../../core/expr/index.js";
import { submit } from "../../apps/shared/resolve-missing-input.js";
import { parseFactLines } from "../../editor/testrun/index.js";
import * as claim from "../../apps/claim/case.js";

const readJson = (rel) => JSON.parse(readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8"));
const claimFlow = readJson("flows/claim.flow.json");

const VALID = ["2024-02-29", "2000-02-29", "2025-12-31", "2025-01-01", "0001-01-01", "0000-01-01", "0050-06-15", "9999-12-31", "2024-04-30"];
const INVALID = ["2025-13-45", "2025-02-30", "2023-02-29", "1900-02-29", "2025-00-10", "2025-01-00", "2025-04-31", "2025-11-31", "2025-1-01", "25-01-01", "2025-01-011", " 2025-01-01", "2025-01-01\n", "", "x"];

describe("isIsoDate", () => {
  it.each(VALID)("accepts %s", (d) => expect(isIsoDate(d)).toBe(true));
  it.each(INVALID)("rejects %j", (d) => expect(isIsoDate(d)).toBe(false));
  it("rejects non-strings", () => {
    for (const v of [undefined, null, 20250101, {}, ["2025-01-01"]]) expect(isIsoDate(v)).toBe(false);
  });
  it("agrees with the calendar for every day of years 1999 to 2001 and 2023 to 2025", () => {
    for (const y of [1999, 2000, 2001, 2023, 2024, 2025]) {
      for (let m = 1; m <= 12; m++) {
        for (let d = 1; d <= 33; d++) {
          const text = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
          const dt = new Date(Date.UTC(y, m - 1, d));
          const real = dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
          expect(isIsoDate(text), text).toBe(real);
        }
      }
    }
  });
});

describe("all four call sites give the same answer", () => {
  const cases = [...VALID, "2025-13-45", "2025-02-30", "2023-02-29", "2025-04-31", "2025-00-10"];

  it("Expression_Parser", () => {
    for (const d of cases) expect(parse(`x == ${d}`).ok, d).toBe(isIsoDate(d));
  });

  it("Claim_App date entry", () => {
    for (const d of cases) {
      const s = claim.startCase(claimFlow, {});
      expect(claim.setAccountDate(s, "dateOfLoss", "accountA", { text: d }).ok, d).toBe(isIsoDate(d));
    }
  });

  it("Resolve_Missing_Input rejects an impossible YYYY-MM-DD value and leaves the case unchanged", () => {
    const s = claim.startCase(claimFlow, {});
    for (const d of cases) {
      const r = submit(claimFlow, s.result, "dateOfLoss@accountA", d);
      expect(r.ok, d).toBe(isIsoDate(d));
      if (!r.ok) expect(r.error).toMatch(/calendar|date/i);
      else expect(r.result.facts["dateOfLoss@accountA"].value).toEqual({ kind: "date", value: d });
    }
    // Text that does not have the YYYY-MM-DD shape is still an ordinary string answer.
    const free = submit(claimFlow, s.result, "dateOfLoss@accountA", "next tuesday");
    expect(free.ok).toBe(true);
    expect(free.result.facts["dateOfLoss@accountA"].value).toEqual({ kind: "string", value: "next tuesday" });
  });

  it("editor Test_Run fact lines", () => {
    for (const d of cases) {
      const r = parseFactLines(`when = ${d}`);
      expect(r.ok, d).toBe(isIsoDate(d));
      if (r.ok) expect(r.facts.when.value).toEqual({ kind: "date", value: d });
      else expect(r.error).toMatch(/line 1/);
    }
    expect(parseFactLines("note = hello").facts.note.value).toEqual({ kind: "string", value: "hello" });
    expect(parseFactLines("n = 12").facts.n.value).toEqual({ kind: "number", value: 12 });
  });

  it("no other copy of the date pattern is left in core, apps or editor", () => {
    const sources = ["core/expr/parse.js", "apps/claim/case.js", "apps/shared/resolve-missing-input.js", "editor/testrun/index.js"];
    for (const f of sources) {
      const text = readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
      expect(text, f).not.toMatch(/\\d\{4\}-\\d\{2\}-\\d\{2\}\$/);
      expect(text, f).not.toMatch(/Date\.UTC|new Date\(/);
    }
  });
});
