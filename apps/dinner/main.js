// Dinner page. Everything shown is derived from the latest EngineResult in one render,
// so the candidate disappears in the same update when a required fact goes UNKNOWN.
// No network, no model calls.
import dinnerFlow from "../../flows/dinner.flow.json";
import { sortFixtures } from "../../core/model/index.js";
import { renderResult } from "../shared/result-view.js";
import { el, field, textInput, errorNote, sampleSelect, outstandingSection } from "../shared/dom.js";
import { mount, scheduleRender } from "../shared/render.js";
import { listOutstanding } from "../shared/resolve-missing-input.js";
import { NOTE, PREFERENCES, answerMissing, candidateOf, handoffMessage, setAllergy, setPantry, setPreference, startCase, statusLabel } from "./case.js";

const fixtures = sortFixtures(Object.values(import.meta.glob("../../fixtures/dinner/*.json", { eager: true, import: "default" })));

let state = startCase(dinnerFlow);
let message = "";
let declaredText = "";

const apply = (r) => {
  if (r.ok) { state = r.state; message = ""; } else message = r.error;
  scheduleRender(render);
};
const knownText = (fact) => (fact?.tag === "KNOWN" ? String(fact.value.value) : "");

/** Set a fact through `setter` and re-render; no failure path for these inputs. */
const update = (setter, ...args) => { state = setter(state, ...args); message = ""; scheduleRender(render); };

function pantryRow(facts) {
  const pantry = textInput({ placeholder: "rice, beans, onion", value: knownText(facts.pantry), cls: "wide" });
  pantry.addEventListener("change", () => update(setPantry, pantry.value));
  return field("Pantry", pantry);
}

function cuisineRow(facts) {
  const pref = el("select");
  pref.append(new Option("No preference", ""));
  PREFERENCES.forEach((p) => pref.append(new Option(p, p)));
  pref.value = knownText(facts.preference);
  pref.addEventListener("change", () => update(setPreference, pref.value));
  return field("Cuisine", pref);
}

const ALLERGY_MODES = [["unknown", "Not answered"], ["none", "None"], ["declared", "Declare one"]];

function allergyRow(facts) {
  const tag = facts.allergies?.tag;
  const mode = tag === "KNOWN" ? "declared" : tag === "ABSENT" ? "none" : "unknown";
  const group = el("fieldset", "row");
  group.append(el("legend", null, "Allergies"));
  for (const [value, text] of ALLERGY_MODES) {
    const radio = el("input");
    radio.type = "radio"; radio.name = "allergy"; radio.value = value; radio.checked = mode === value;
    radio.addEventListener("change", () => { if (value !== "declared") apply(setAllergy(state, value)); });
    const l = el("label", "check");
    l.append(radio, el("span", null, text));
    group.append(l);
  }
  const allergen = textInput({ placeholder: "Allergy name", name: "Allergy name", value: tag === "KNOWN" ? knownText(facts.allergies) : declaredText });
  allergen.addEventListener("input", () => { declaredText = allergen.value; });
  const declare = el("button", "secondary", "Declare");
  declare.addEventListener("click", () => apply(setAllergy(state, "declared", allergen.value)));
  group.append(allergen, declare);
  return group;
}

function controls() {
  const box = el("section");
  const facts = state.result.facts;
  box.append(el("h2", null, "Tonight"), pantryRow(facts), cuisineRow(facts), allergyRow(facts));
  if (message) box.append(errorNote(message));
  return box;
}

function outstanding() {
  return outstandingSection(listOutstanding(state.result, state.flow), (item, row) => {
    if (item.factId === "allergies") {
      const none = el("button", null, "No allergies");
      none.addEventListener("click", () => apply(setAllergy(state, "none")));
      row.append(none, el("span", "note", "or declare one above"));
      return;
    }
    const input = textInput({ name: `Answer for ${item.factId}`, placeholder: "Answer" });
    const submit = el("button", null, "Submit");
    submit.addEventListener("click", () => apply(answerMissing(state, item.factId, input.value)));
    row.append(input, submit);
  });
}

function resultSection() {
  const box = el("section");
  box.append(el("h2", null, "Result"), renderResult(state.result, { statusText: statusLabel(state) }));
  const handoff = handoffMessage(state);
  if (handoff) box.append(el("div", "handoff card", handoff));
  const dish = candidateOf(state);
  if (dish) {
    const card = el("div", "candidate card");
    card.append(el("h3", null, `Candidate: ${dish.name}`), el("p", "note", dish.uses.length ? `Matches pantry: ${dish.uses.join(", ")}` : "Built from what you listed."));
    box.append(card);
  }
  return box;
}

function introSection() {
  const box = el("section");
  box.append(el("p", "ghost-note", NOTE), sampleSelect(fixtures, (f) => {
    state = startCase(dinnerFlow, f.case.facts, f.case.inputRevision);
    message = "";
    render();
  }));
  return box;
}

function render() {
  mount(document.getElementById("app"), [introSection(), controls(), resultSection(), outstanding()]);
}

render();
