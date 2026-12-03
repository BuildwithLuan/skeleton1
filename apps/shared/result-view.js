// Shared result display: protocol, versions, status and the Trace with reasons.
// Built with DOM nodes and textContent only (no innerHTML).

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

/** Plain-data description of a result; the DOM render is a thin layer on top. */
export function describeResult(result) {
  return {
    versions: `${result.protocol} | pack ${result.packId} ${result.packVersion} | flow ${result.flowId} ${result.flowVersion} | revision ${result.inputRevision}`,
    status: result.status,
    trace: result.trace.map((t) => ({ blockId: t.blockId, exit: t.exit, reason: t.reason, evidenceRefs: [...t.evidenceRefs] })),
  };
}

/** @param {{statusText?: string}} [opts] statusText overrides the visible status label (e.g. READY wording). */
export function renderResult(result, opts = {}) {
  const d = describeResult(result);
  const box = el("section", "result");
  const status = el("p", `status status-${d.status}`, opts.statusText ?? d.status);
  status.dataset.status = d.status;
  status.setAttribute("role", "status");
  box.append(status, el("p", "versions", d.versions));
  const ol = el("ol", "trace");
  for (const t of d.trace) {
    const li = el("li");
    li.append(el("strong", null, `${t.blockId} \u2192 ${t.exit}`), el("span", null, `: ${t.reason}`));
    if (t.evidenceRefs.length) li.append(el("em", "refs", ` [evidence: ${t.evidenceRefs.join(", ")}]`));
    ol.append(li);
  }
  box.append(el("h3", null, "Trace"), ol);
  return box;
}

export { el };
