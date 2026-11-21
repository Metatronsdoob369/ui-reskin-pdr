# Architectural journal

## 2026-11-20 — Nearmap REA analysis, not a reskin

Context: the Nearmap-to-NOdrone PDR (PR #5) studied the marketing surface. This job studies how the public MapBrowser scripts implement 3D, survey dates, and AI overlays. Decision: capture unauthenticated pages only, keep raw bundles in gitignored `workspace/nearmap/`, and write `examples/nearmap-analysis/REPORT.md`. MapBrowser's script shell is public; the identity login gates the live viewer. No native binary turned up, so Ghidra stays unused. Secrets shipped in the client bundle are not copied into git.

## 2026-11-08 — Purpose made explicit via Thoth

Context: agents could read `examples/cosine-site` first and treat this as a Cosine-only reskin tool. Decision: add `.thoth/memory.yaml` plus hooks so every session sees the real scope (understand different systems, experiment with capabilities, stand up license-allowing revenue-generating repos). Alternatives: only rewrite `SKILL.md` (easy to skip) or wait for a README (none exists). Outcome: hook files point at the manifest.

## 2026-11-08 — Stitch stays a sibling

Context: visual After screens may later come from `@google/stitch-sdk`. Decision: keep that package at `~/Projects/stitch-sdk`, not in this skill’s `package.json` / lockfile / `node_modules`. Reason: shared install and keys would make w5 agents treat Stitch as part of the PDR skill.

## 2026-11-12 — Ghidra test theme removed

Ghidra test theme removed 2026-11-12; Ghidra's role is analysis through REA (ghidra-via-rea).

## 2026-11-12 — Ghidra analysis goes through REA

Context: the removed test theme left Ghidra's role as analysis, with no path written down. Decision: document Ghidra-the-engine as a late REA provider (`provider_id: ghidra`), and add a thin CLI wrapper that writes `workspace/<job>/ghidra-evidence.json` and exits non-zero when that provider is missing. GTheme stays the Swing theming path. PDR section 1 may cite provenance `ghidra`; section 4 paths stay on the pack or recovered source. Live proof waits for a binary Preston names. Alternatives rejected: vendoring Ghidra, calling its headless launcher from this skill, or treating decompiler text as section 4 paths.

## 2026-11-05 — High-level inventory merged

PR #1 (`286ba532`). Inventory is read-only and writes outside the target; `check-pdr.mjs` enforces that. Cosine and Signal are worked examples of two different stacks (Astro vs Next.js).
