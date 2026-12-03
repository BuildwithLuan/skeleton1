// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { mount } from "../../apps/shared/render.js";

describe("mount", () => {
  it("keeps keyboard focus on the same control after the DOM is rebuilt", () => {
    const root = document.createElement("div");
    document.body.append(root);
    const build = () => ["a", "b", "c"].map((n) => { const i = document.createElement("input"); i.id = n; return i; });
    mount(root, build());
    root.querySelector("#b").focus();
    mount(root, build());
    expect(document.activeElement.id).toBe("b");
  });
  it("does not steal focus when nothing in the root had it", () => {
    const root = document.createElement("div");
    document.body.append(root);
    document.body.focus();
    mount(root, [document.createElement("input")]);
    expect(root.contains(document.activeElement)).toBe(false);
  });
});
