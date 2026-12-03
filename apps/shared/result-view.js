// Shared result display: status badge, protocol and versions, and the Trace with reasons.
import { el, statusBadge } from "./dom.js";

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
  box.append(statusBadge(d.status, opts.statusText ?? d.status), el("p", "versions", d.versions));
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
