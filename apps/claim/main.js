// Claim page. Renders the latest EngineResult; every change calls core/engine.
// No network, no model calls. Fixtures are bundled at build time.
import claimFlow from "../../flows/claim.flow.json";
import { sortFixtures } from "../../core/model/index.js";
import { renderResult } from "../shared/result-view.js";
import { el, labelled, textInput, errorNote, sampleSelect, outstandingSection } from "../shared/dom.js";
import { mount, scheduleRender } from "../shared/render.js";
import { listOutstanding } from "../shared/resolve-missing-input.js";
import { ACCOUNTS, answerMissing, DATE_FIELDS, NOT_A_DECISION, acknowledgeResult, evidenceFor, factIdOf, handoffPreview, setAccountDate, setRoofPhoto, startCase, statusLabel } from "./case.js";

const fixtures = sortFixtures(Object.values(import.meta.glob("../../fixtures/claim/*.json", { eager: true, import: "default" })));

let state = startCase(claimFlow);
let drawerFact = null;
let message = "";

const valueText = (fact) => (fact?.tag === "KNOWN" ? String(fact.value.value) : "");
const refText = (fact) => (fact?.evidenceRefs?.[0] === "entered-by-user" ? "" : (fact?.evidenceRefs?.[0] ?? ""));
const tagBadge = (fact) => { const tag = fact?.tag ?? "UNKNOWN"; return el("span", `tag tag-${tag}`, tag); };

function commit(r) {
  if (r.ok) { state = { ...state, result: r.result }; message = ""; } else message = r.error;
  scheduleRender(render);
}

function showEvidenceButton(factId, name) {
  const b = labelled(el("button", "secondary", "Evidence"), name);
  b.addEventListener("click", () => { drawerFact = factId; scheduleRender(render); });
  return b;
}

/** One date fact of one account: state, date, evidence ref, "none on record", evidence button. */
function dateCell(field, account) {
  const id = factIdOf(field.key, account);
  const fact = state.result.facts[id];
  const date = textInput({ placeholder: "YYYY-MM-DD", name: `${field.label}, ${account}`, value: valueText(fact) });
  const ev = textInput({ placeholder: "Evidence ref", name: `${field.label} evidence ref, ${account}`, value: refText(fact) });
  const none = el("input");
  none.type = "checkbox";
  none.checked = fact?.tag === "ABSENT";
  const apply = () => commit(setAccountDate(state, field.key, account, { text: date.value, absent: none.checked, evidence: ev.value }));
  for (const control of [date, ev, none]) control.addEventListener("change", apply);

  const cell = el("div", "fact-cell");
  const head = el("div", "cell-head");
  head.append(el("strong", null, field.label), tagBadge(fact));
  const noneLabel = el("label", "check");
  noneLabel.append(none, el("span", null, "None on record"));
  const actions = el("div", "row");
  actions.append(noneLabel, showEvidenceButton(id, `Show evidence for ${field.label}, ${account}`));
  cell.append(head, date, ev, actions);
  return cell;
}

function accountsSection() {
  const box = el("section");
  box.append(el("h2", null, "Source accounts"));
  for (const account of ACCOUNTS) {
    const block = el("div", "account");
    block.append(el("h3", null, account));
    const grid = el("div", "fact-grid");
    grid.append(...DATE_FIELDS.map((f) => dateCell(f, account)));
    block.append(grid);
    box.append(block);
  }
  box.append(roofPhotoRow());
  if (message) box.append(errorNote(message));
  return box;
}

function roofPhotoRow() {
  const fact = state.result.facts.roofPhoto;
  const photo = textInput({ placeholder: "Photo reference", name: "Roof photo reference", value: valueText(fact) });
  const ev = textInput({ placeholder: "Evidence ref", name: "Roof photo evidence ref", value: refText(fact) });
  const apply = () => commit(setRoofPhoto(state, photo.value, ev.value));
  photo.addEventListener("change", apply);
  ev.addEventListener("change", apply);
  const cell = el("div", "fact-cell wide");
  const head = el("div", "cell-head");
  head.append(el("strong", null, "Roof photo"), tagBadge(fact));
  const row = el("div", "row");
  row.append(photo, ev, showEvidenceButton("roofPhoto", "Show evidence for Roof photo"));
  cell.append(head, row);
  return cell;
}

function drawer() {
  const box = el("section", "drawer");
  box.append(el("h3", null, "Evidence drawer"));
  if (!drawerFact) { box.append(el("p", "note", "Choose \"Evidence\" on a fact to list its evidence refs.")); return box; }
  const refs = evidenceFor(state.result, drawerFact);
  box.append(el("p", null, `Fact: ${drawerFact}`));
  if (refs.length === 0) box.append(el("p", "note", "No evidence refs recorded."));
  else { const ul = el("ul"); refs.forEach((r) => ul.append(el("li", null, r))); box.append(ul); }
  return box;
}

function outstanding() {
  return outstandingSection(listOutstanding(state.result, state.flow), (item, row) => {
    const input = textInput({ placeholder: item.factId.startsWith("dateOfLoss") ? "YYYY-MM-DD" : "Answer", name: `Answer for ${item.factId}` });
    const submit = el("button", null, "Submit");
    submit.addEventListener("click", () => commit(answerMissing(state, item.factId, input.value)));
    row.append(input, submit);
  });
}

function handoffCard() {
  const ho = handoffPreview(state);
  if (!ho) return null;
  const card = el("div", "handoff card");
  card.append(el("h3", null, `Handoff preview: ${ho.target}`));
  ho.reasons.forEach((r) => card.append(el("p", null, r)));
  card.append(el("p", "refs", `Evidence: ${ho.evidenceRefs.join(", ") || "none recorded"}`), el("p", "note", ho.note));
  return card;
}

function reviewRow() {
  const row = el("div", "row");
  const who = textInput({ placeholder: "Reviewer name", name: "Reviewer name" });
  const record = el("button", null, "Record human review");
  record.addEventListener("click", () => {
    const r = acknowledgeResult(state, who.value);
    if (r.ok) { state = { ...state, result: r.result }; message = ""; } else message = r.error.message;
    scheduleRender(render);
  });
  row.append(who, record);
  return row;
}

function resultSection() {
  const box = el("section");
  box.append(el("h2", null, "Result"), renderResult(state.result, { statusText: statusLabel(state) }));
  const handoff = handoffCard();
  if (handoff) box.append(handoff);
  if (state.result.status === "READY") box.append(reviewRow());
  return box;
}

function introSection() {
  const box = el("section");
  box.append(el("p", "ghost-note", NOT_A_DECISION), sampleSelect(fixtures, (f) => {
    state = startCase(claimFlow, f.case.facts, f.case.inputRevision);
    drawerFact = null;
    message = "";
    scheduleRender(render);
  }));
  return box;
}

function render() {
  mount(document.getElementById("app"), [introSection(), accountsSection(), resultSection(), outstanding(), drawer()]);
}

render();
