// Re-render helper shared by both apps. The pages rebuild their DOM from the latest
// EngineResult. Two things must survive a rebuild: keyboard focus, and a click that
// started while the rebuild was triggered by the previous field's `change` event.

let pointerDown = false;
let pending = null;

if (typeof document !== "undefined") {
  const release = () => {
    if (!pointerDown) return;
    pointerDown = false;
    setTimeout(() => { const f = pending; pending = null; if (f) f(); }, 0);
  };
  document.addEventListener("pointerdown", () => { pointerDown = true; }, true);
  document.addEventListener("pointerup", release, true);
  document.addEventListener("pointercancel", release, true);
}

const FOCUSABLE = "input, select, textarea, button";

/** Replace the children of `root` with `nodes`, keeping focus on the same control (by position). */
export function mount(root, nodes) {
  const old = [...root.querySelectorAll(FOCUSABLE)];
  const idx = old.indexOf(document.activeElement);
  root.replaceChildren(...nodes);
  if (idx >= 0) root.querySelectorAll(FOCUSABLE)[idx]?.focus();
  announce(root);
}

let lastAnnounced = "";

/** Copy the status text into the fixed #live region (outside the rebuilt root). Skips unchanged text. */
function announce(root) {
  const live = document.getElementById("live");
  if (!live) return;
  const status = root.querySelector('[role="status"]');
  status?.setAttribute("aria-live", "off"); // announced once through #live instead
  const text = status?.textContent ?? "";
  if (text === lastAnnounced) return;
  lastAnnounced = text;
  live.textContent = text;
}

/**
 * Run `fn` (a render) after the current event finishes. While a pointer press is in progress
 * it waits for the release, so the button under the pointer is not replaced before its click.
 */
export function scheduleRender(fn) {
  if (pointerDown) { pending = fn; return; }
  setTimeout(fn, 0);
}
