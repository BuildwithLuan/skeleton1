// Claim page. Renders the latest EngineResult; every change calls core/engine.
// No network, no model calls. Fixtures are bundled at build time.
import claimFlow from "../../flows/claim.flow.json";
import { renderResult, el } from "../shared/result-view.js";
import { mount, scheduleRender } from "../shared/render.js";
import { listOutstanding } from "../shared/resolve-missing-input.js";
import { ACCOUNTS, answerMissing, DATE_FIELDS, NOT_A_DECISION, acknowledgeResult, evidenceFor, factIdOf, handoffPreview, setAccountDate, setRoofPhoto, startCase, statusLabel } from "./case.js";

const fixtureModules = import.meta.glob("../../fixtures/claim/*.json", { eager: true, import: "default" });
const fixtures = Object.keys(fixtureModules).sort().map((k) => fixtureModules[k]);

let state = startCase(claimFlow);
let drawerFact = null;
let message = "";

const valueText = (fact) => (fact?.tag === "KNOWN" ? String(fact.value.value) : "");
const refText = (fact) => (fact?.evidenceRefs?.[0] === "entered-by-user" ? "" : (fact?.evidenceRefs?.[0] ?? ""));

function commit(r) {
  if (r.ok) { state = { ...state, result: r.result }; message = ""; } else message = r.error;
  scheduleRender(render);
}
const label = (node, text) => { node.setAttribute("aria-label", text); return node; };

function accountTable() {
  const t = el("table");
  const head = el("tr");
  head.append(el("th", null, "Source account"), ...DATE_FIELDS.map((f) => el("th", null, f.label)));
  t.append(head);
  for (const account of ACCOUNTS) {
    const tr = el("tr");
    tr.append(el("th", null, account));
    for (const f of DATE_FIELDS) {
      const id = factIdOf(f.key, account);
      const fact = state.result.facts[id];
      const date = el("input"); date.type = "text"; date.placeholder = "YYYY-MM-DD"; date.value = valueText(fact); date.size = 11; label(date, `${f.label}, ${account}`);
      const ev = el("input"); ev.type = "text"; ev.placeholder = "evidence ref"; ev.value = refText(fact); ev.size = 14; label(ev, `${f.label} evidence ref, ${account}`);
      const none = el("input"); none.type = "checkbox"; none.checked = fact?.tag === "ABSENT";
      const apply = () => commit(setAccountDate(state, f.key, account, { text: date.value, absent: none.checked, evidence: ev.value }));
      date.addEventListener("change", apply); ev.addEventListener("change", apply); none.addEventListener("change", apply);
      const show = el("button", "secondary", "evidence"); label(show, `Show evidence for ${f.label}, ${account}`);
      show.addEventListener("click", () => { drawerFact = id; scheduleRender(render); });
      const td = el("td");
      const l = el("label", null, " none on record"); l.prepend(none);
      td.append(el("div", null, `${fact?.tag ?? "UNKNOWN"}`), date, ev, l, show);
      tr.append(td);
    }
    t.append(tr);
  }
  return t;
}

function drawer() {
  const box = el("section", "drawer");
  box.append(el("h3", null, "Evidence drawer"));
  if (!drawerFact) { box.append(el("p", "note", "Choose \"evidence\" on a fact to list its evidence refs.")); return box; }
  const refs = evidenceFor(state.result, drawerFact);
  box.append(el("p", null, `Fact: ${drawerFact}`));
  if (refs.length === 0) box.append(el("p", "note", "No evidence refs recorded."));
  else { const ul = el("ul"); refs.forEach((r) => ul.append(el("li", null, r))); box.append(ul); }
  return box;
}

function outstanding() {
  const box = el("section");
  box.append(el("h3", null, "Resolve missing input"));
  const items = listOutstanding(state.result, state.flow);
  if (items.length === 0) { box.append(el("p", "note", "Nothing outstanding.")); return box; }
  for (const it of items) {
    const row = el("div", "row");
    const input = el("input"); input.type = "text"; input.placeholder = it.factId.startsWith("dateOfLoss") ? "YYYY-MM-DD" : "answer"; label(input, `Answer for ${it.factId}`);
    const b = el("button", null, "Submit");
    b.addEventListener("click", () => commit(answerMissing(state, it.factId, input.value)));
    row.append(el("span", null, `${it.prompt} (${it.factId})`), input, b);
    box.append(row);
  }
  return box;
}

function render() {
  const app = document.getElementById("app");
  const parts = [];
  const intro = el("section");
  intro.append(el("p", "ghost-note", NOT_A_DECISION));
  const sel = el("select"); label(sel, "Load a synthetic sample");
  sel.append(new Option("Load a synthetic sample...", ""));
  fixtures.forEach((f, i) => sel.append(new Option(f.name, String(i))));
  sel.addEventListener("change", () => {
    const f = fixtures[Number(sel.value)];
    if (f) { state = startCase(claimFlow, f.case.facts, f.case.inputRevision); drawerFact = null; message = ""; render(); }
  });
  intro.append(sel);
  parts.push(intro);

  const table = el("section"); table.append(el("h2", null, "Source accounts"), accountTable());
  const roofFact = state.result.facts.roofPhoto;
  const roof = el("div", "row");
  const roofIn = el("input"); roofIn.type = "text"; roofIn.placeholder = "roof photo reference"; label(roofIn, "Roof photo reference"); roofIn.value = valueText(roofFact);
  const roofEv = el("input"); roofEv.type = "text"; roofEv.placeholder = "evidence ref"; label(roofEv, "Roof photo evidence ref"); roofEv.value = refText(roofFact);
  const roofApply = () => commit(setRoofPhoto(state, roofIn.value, roofEv.value));
  roofIn.addEventListener("change", roofApply); roofEv.addEventListener("change", roofApply);
  const roofShow = el("button", "secondary", "evidence");
  roofShow.addEventListener("click", () => { drawerFact = "roofPhoto"; scheduleRender(render); });
  roof.append(el("span", null, `Roof photo (${roofFact?.tag ?? "UNKNOWN"})`), roofIn, roofEv, roofShow);
  table.append(roof);
  if (message) { const err = el("p", "err", message); err.setAttribute("role", "alert"); table.append(err); }
  parts.push(table);

  const res = el("section");
  res.append(el("h2", null, "Result"), renderResult(state.result, { statusText: statusLabel(state) }));
  const ho = handoffPreview(state);
  if (ho) {
    const h = el("div", "handoff card");
    h.append(el("h3", null, `Handoff preview: ${ho.target}`));
    ho.reasons.forEach((r) => h.append(el("p", null, r)));
    h.append(el("p", "refs", `Evidence: ${ho.evidenceRefs.join(", ") || "none recorded"}`), el("p", "note", ho.note));
    res.append(h);
  }
  if (state.result.status === "READY") {
    const row = el("div", "row");
    const who = el("input"); who.type = "text"; who.placeholder = "reviewer name"; label(who, "Reviewer name");
    const b = el("button", null, "Record human review");
    b.addEventListener("click", () => {
      const r = acknowledgeResult(state, who.value);
      if (r.ok) { state = { ...state, result: r.result }; message = ""; } else message = r.error.message;
      render();
    });
    row.append(who, b);
    res.append(row);
  }
  parts.push(res, outstanding(), drawer());
  mount(app, parts);
}

render();
