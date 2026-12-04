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

describe("mount live region", () => {
  const status = (t) => { const p = document.createElement("p"); p.setAttribute("role", "status"); p.textContent = t; return p; };
  it("copies the status text into a stable #live node and only when it changes", () => {
    document.body.innerHTML = '<main id="app"></main><div id="live" aria-live="polite"></div>';
    const root = document.getElementById("app");
    const live = document.getElementById("live");
    mount(root, [status("Waiting for input")]);
    expect(live.textContent).toBe("Waiting for input");
    expect(root.querySelector("[role=status]").getAttribute("aria-live")).toBe("off");
    live.textContent = "";
    mount(root, [status("Waiting for input")]);
    expect(live.textContent).toBe("");
    mount(root, [status("Investigation checklist ready")]);
    expect(live.textContent).toBe("Investigation checklist ready");
    expect(document.getElementById("live")).toBe(live);
  });
});
