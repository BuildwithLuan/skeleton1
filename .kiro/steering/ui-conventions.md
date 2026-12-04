---
inclusion: fileMatch
fileMatchPattern: ["apps/**", "editor/**"]
---

# UI conventions (rules the code already follows)

- Text reaches the page only through `textContent`, using the builders in `apps/shared/dom.js` (`el`, `field`, `errorNote`, `statusBadge`). No `innerHTML`, `insertAdjacentHTML`, `eval` or `new Function`.
- Re-render with `mount()` from `apps/shared/render.js`, which keeps keyboard focus on the same control. Use `scheduleRender` so a click is not lost while a `change` event rebuilds the DOM.
- Give controls an accessible name (`labelled()` or `aria-label`). Errors use `role="alert"` and statuses use `role="status"`.
- No network calls and no model calls in `apps/`, `editor/` or `core/`. Flows, fixtures and samples are bundled at build time.
- Result wording follows `safety.md`: claim READY is shown as "Investigation checklist ready", REVIEWED as a recorded human review (`REVIEWED_LABEL`), dinner output as "Candidate: ..." with no safety claim.
- Use synthetic data only.
