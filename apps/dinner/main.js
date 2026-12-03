// Dinner page. Everything shown is derived from the latest EngineResult in one render,
// so the candidate disappears in the same update when a required fact goes UNKNOWN.
// No network, no model calls.
import dinnerFlow from "../../flows/dinner.flow.json";
import { renderResult, el } from "../shared/result-view.js";
import { listOutstanding } from "../shared/resolve-missing-input.js";
import { NOTE, PREFERENCES, answerMissing, candidateOf, handoffMessage, setAllergy, setPantry, setPreference, startCase, statusLabel } from "./case.js";

const fixtureModules = import.meta.glob("../../fixtures/dinner/*.json", { eager: true, import: "default" });
const fixtures = Object.keys(fixtureModules).sort().map((k) => fixtureModules[k]);

let state = startCase(dinnerFlow);
let message = "";
let declaredText = "";

const apply = (r) => {
  if (r.ok) { state = r.state; message = ""; } else message = r.error;
  render();
};
const field = (label, node) => { const l = el("label", null, `${label} `); l.append(node); return l; };

function controls() {
  const box = el("section");
  box.append(el("h2", null, "Tonight"));
  const facts = state.result.facts;

  const pantry = el("input"); pantry.type = "text"; pantry.size = 36; pantry.placeholder = "rice, beans, onion";
  pantry.value = facts.pantry?.tag === "KNOWN" ? String(facts.pantry.value.value) : "";
  pantry.addEventListener("change", () => { state = setPantry(state, pantry.value); message = ""; render(); });
  box.append(el("div", "row")); box.lastChild.append(field("Pantry", pantry));

  const pref = el("select");
  pref.append(new Option("(no preference)", ""));
  PREFERENCES.forEach((p) => pref.append(new Option(p, p)));
  pref.value = facts.preference?.tag === "KNOWN" ? String(facts.preference.value.value) : "";
  pref.addEventListener("change", () => { state = setPreference(state, pref.value); message = ""; render(); });
  box.append(el("div", "row")); box.lastChild.append(field("Cuisine", pref));

  const mode = facts.allergies?.tag === "KNOWN" ? "declared" : facts.allergies?.tag === "ABSENT" ? "none" : "unknown";
  const row = el("div", "row");
  row.append(el("span", null, "Allergies:"));
  for (const [value, text] of [["unknown", "not answered yet"], ["none", "none"], ["declared", "declare one"]]) {
    const r = el("input"); r.type = "radio"; r.name = "allergy"; r.value = value; r.checked = mode === value;
    r.addEventListener("change", () => { if (value !== "declared") apply(setAllergy(state, value)); });
    const l = el("label", null, ` ${text}`); l.prepend(r);
    row.append(l);
  }
  const allergen = el("input"); allergen.type = "text"; allergen.placeholder = "allergy name";
  allergen.value = facts.allergies?.tag === "KNOWN" ? String(facts.allergies.value.value) : declaredText;
  allergen.addEventListener("input", () => { declaredText = allergen.value; });
  const declare = el("button", "secondary", "Declare");
  declare.addEventListener("click", () => apply(setAllergy(state, "declared", allergen.value)));
  row.append(allergen, declare);
  box.append(row);
  if (message) box.append(el("p", "err", message));
  return box;
}

function outstanding() {
  const box = el("section");
  box.append(el("h3", null, "Resolve missing input"));
  const items = listOutstanding(state.result, state.flow);
  if (items.length === 0) { box.append(el("p", "note", "Nothing outstanding.")); return box; }
  for (const it of items) {
    const row = el("div", "row");
    row.append(el("span", null, it.prompt));
    if (it.factId === "allergies") {
      const none = el("button", null, "No allergies");
      none.addEventListener("click", () => apply(setAllergy(state, "none")));
      row.append(none, el("span", "note", "or declare one above"));
    } else {
      const input = el("input"); input.type = "text";
      const b = el("button", null, "Submit");
      b.addEventListener("click", () => apply(answerMissing(state, it.factId, input.value)));
      row.append(input, b);
    }
    box.append(row);
  }
  return box;
}

function render() {
  const intro = el("section");
  const sel = el("select");
  sel.append(new Option("Load a synthetic sample...", ""));
  fixtures.forEach((f, i) => sel.append(new Option(f.name, String(i))));
  sel.addEventListener("change", () => {
    const f = fixtures[Number(sel.value)];
    if (f) { state = startCase(dinnerFlow, f.case.facts, f.case.inputRevision); message = ""; render(); }
  });
  intro.append(el("p", "ghost-note", NOTE), sel);

  const res = el("section");
  res.append(el("h2", null, "Result"), renderResult(state.result, { statusText: statusLabel(state) }));
  const handoff = handoffMessage(state);
  if (handoff) res.append(el("div", "handoff card", handoff));
  const dish = candidateOf(state);
  if (dish) {
    const c = el("div", "candidate card");
    c.append(el("h3", null, `Candidate: ${dish.name}`), el("p", "note", dish.uses.length ? `Matches pantry: ${dish.uses.join(", ")}` : "Built from what you listed."));
    res.append(c);
  }
  document.getElementById("app").replaceChildren(intro, controls(), res, outstanding());
}

render();
