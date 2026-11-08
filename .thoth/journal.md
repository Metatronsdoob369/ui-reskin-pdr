# Architectural journal

## 2026-11-08 — Purpose made explicit via Thoth

Context: agents could read `examples/cosine-site` first and treat this as a Cosine-only reskin tool. Decision: add `.thoth/memory.yaml` plus hooks so every session sees the real scope (understand different systems, experiment with capabilities, stand up license-allowing revenue-generating repos). Alternatives: only rewrite `SKILL.md` (easy to skip) or wait for a README (none exists). Outcome: hook files point at the manifest.

## 2026-11-08 — Stitch stays a sibling

Context: visual After screens may later come from `@google/stitch-sdk`. Decision: keep that package at `~/Projects/stitch-sdk`, not in this skill’s `package.json` / lockfile / `node_modules`. Reason: shared install and keys would make w5 agents treat Stitch as part of the PDR skill.

## 2026-11-08 — obsidian-overwatch is a pipeline fixture, not a quality bar

Context: the first manifest cited obsidian-overwatch as the worked Ghidra example in a way that read as endorsement. Decision: keep the files (they prove the pipeline) but state plainly they are not a good or accurate theme. Outcome: agents must not treat that theme as the quality bar.

## 2026-11-08 — obsidian-overwatch was a temporary test, not a Ghidra showcase

Context: the theme files were a temporary test while waiting for other work; they accidentally became treated as a Ghidra showcase. Decision: keep the files (the HTML preview is enough to show two identical palettes) but state that Ghidra is meant to be used in conjunction with REA, not as a standalone theme example. Outcome: agents must not treat obsidian-overwatch as a product or the Ghidra capability.

## 2026-11-05 — High-level inventory merged

PR #1 (`286ba532`). Inventory is read-only and writes outside the target; `check-pdr.mjs` enforces that. Cosine and Signal are worked examples of two different stacks (Astro vs Next.js).
