---
inclusion: always
---

# BranchKit product

## Purpose
BranchKit is a skeleton for building **stop-aware decision flows**. A designer assembles a procedure from blocks, and one deterministic engine runs it. Every condition has three exits (yes / no / **unknown**), so missing information never silently passes to "ready". The designer authors and repairs flows together with Kiro.

## The two apps (same skeleton)
- `apps/claim`: property claim triage assistant (synthetic data only).
- `apps/dinner`: dinner menu picker.

## Core idea
- **The runtime has no AI.** The engine executes only approved, structured flow JSON. Same input gives the same output and the same trace.
- **Kiro is the AI at authoring time**:
  1. (Primary) Gap finding: find conditions with unwired exits and any path where an UNKNOWN fact reaches Stop: Ready (READY, REVIEWED or a dinner candidate), and propose blocks that close the gap.
  2. (Secondary) Text to expression: convert a plain-words condition into the fixed expression grammar. Save only after the designer approves.

## Non-goals
- Runtime LLM calls.
- Model training.
- Eligibility, coverage, payout or fraud decisions.
- Food-safety assurance.
- Servers, accounts or databases.
- Real cases, employer material or unpublished patent material.

## Stack
Node 22, plain ES modules, Vite static build, Google Blockly (Apache-2.0). No server. Repository license: MIT.

## Layout
`core/`, `editor/`, `apps/claim/`, `apps/dinner/`, `flows/`, `examples/` (intentional-gap sample, not linted by `lint:flows`), `fixtures/`, `tests/`, `.kiro/` (steering, hooks, specs, agents), `docs/`.
