---
inclusion: always
---

# Safety rules

- Never make or imply eligibility, coverage, payout or fraud decisions. READY in the claim app is labelled "Investigation checklist ready". REVIEWED records a human review, not a decision.
- Never assure food safety. The dinner app only withholds candidates when allergy facts are unresolved or declared. It does not certify any dish as safe.
- Use synthetic data only. No real cases, employer material, personal data or unpublished patent material in code, fixtures, docs or evidence logs.
- No runtime LLM calls. Do not add model APIs, network calls or AI SDKs to `core/`, `apps/` or `editor/`. Kiro acts only at authoring time.
- No secrets in the repo or `docs/kiro-evidence/`.
- Do not push, deploy or publish until the builder approves the publication gate.
