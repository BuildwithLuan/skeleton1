// Small DOM builders shared by the pages. Text is always set with textContent (no innerHTML).

export const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

/** Give a control an accessible name. Returns the control. */
export const labelled = (node, text) => { node.setAttribute("aria-label", text); return node; };

/** Text input with a placeholder, an accessible name and an optional value. */
export function textInput({ placeholder = "", name, value = "", cls } = {}) {
  const i = el("input", cls);
  i.type = "text";
  i.placeholder = placeholder;
  i.value = value;
  if (name) labelled(i, name);
  return i;
}

/** A visible label wrapping a control: `<label><span>text</span> control</label>`. */
export function field(text, control) {
  const l = el("label", "field");
  l.append(el("span", null, text), control);
  return l;
}

export const errorNote = (message) => {
  const p = el("p", "err", message);
  p.setAttribute("role", "alert");
  return p;
};

/** Select listing synthetic samples; calls `onPick(fixture)` when one is chosen. The first fixture is the first option. */
export function sampleSelect(fixtures, onPick) {
  const sel = labelled(el("select"), "Load a synthetic sample");
  sel.append(new Option("Load a synthetic sample\u2026", ""));
  fixtures.forEach((f, i) => sel.append(new Option(f.name, String(i))));
  sel.addEventListener("change", () => { const f = fixtures[Number(sel.value)]; if (f) onPick(f); });
  return sel;
}

/** "Resolve missing input" section: one row per missing fact, `addControls(item, row)` fills each row. */
export function outstandingSection(items, addControls) {
  const box = el("section");
  box.append(el("h3", null, "Resolve missing input"));
  if (items.length === 0) { box.append(el("p", "note", "Nothing outstanding.")); return box; }
  for (const item of items) {
    const row = el("div", "row");
    row.append(el("span", "grow", item.prompt));
    addControls(item, row);
    box.append(row);
  }
  return box;
}

/** Colour-coded status pill. `data-status` is the engine status; `text` is the visible label. */
export function statusBadge(status, text = status) {
  const b = el("p", `status status-${status}`, text);
  b.dataset.status = status;
  b.setAttribute("role", "status");
  return b;
}
