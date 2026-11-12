# Changelog

## 2026-11-02

- Initial skill creation.
- Token searches pass the pattern with `-e` so custom properties are counted.
- `scripts/ui-pack.sh` reads `references/pdr-system-prompt.md` instead of embedding a second copy.
- Section 6 inlines component bodies by style-debt until a line budget, then lists the remaining paths.
- A relative output path is resolved before the script enters the target repo.
- Section 8 detects Tailwind v4 `@import "tailwindcss"` and `@theme` blocks.
- `scripts/web-extract.sh`: runtime DOM/CSS extractor. Playwright when Node can resolve it, otherwise curl. A missing URL exits non-zero.
- Playwright 1.64.1 pinned in the skill's `package.json`. `web-extract.sh` sets `NODE_PATH` to the skill's `node_modules` and waits for `load` plus up to 8 s of network idle, so dev servers that never go idle still render.
- Prunes vendored dependency folders (`3rdparty`, `third_party`, `ThirdParty`, `bower_components`, and similar). Sections 4 and 5/5b inline files shallowest path first within line budgets of 1200 and 1600, then list the rest by path.
- `ui-pack.sh` accepts a git URL. It shallow-clones to a temp dir (no credential prompt, no LFS, symlinks as plain files), records URL, ref, and commit in the payload header, and removes the clone on exit. `UI_PACK_REF` selects a branch or tag.
- Recovered mode: `web-extract.sh` section 5 probes every loaded script for a source map. `scripts/sourcemap-probe.mjs --recover` rebuilds embedded sources (no `node_modules`, path-traversal guarded) with `PROVENANCE.tsv`. `references/recovered-mode.md` covers the reverse-engineering handoff for app bundles and the provenance rules for PDR sections 1, 4, and 6. New eval `recovered-sourcemap`.
- REA handoff now names the installed `reverse-engineer-anything` skill and its `javascript-applications.md` reference (the old `reverse-engineering` / `js-electron-wasm.md` pointers did not exist). Documents the CLI fallback, ASAR extraction with `@electron/asar`, and that REA source recovery is deminified code that needs Linux x64.
- Java/Swing GTheme support. `scripts/gtheme.mjs catalog` lists every settable id from `*.theme.properties` with defaults and the accepted `lookAndFeel` names; `ui-pack.sh` prints it as section 5c. `gtheme.mjs lint` mirrors Ghidra's theme reader (header, prefixes, sections, duplicates, references, font syntax), flags ids that nothing reads, and checks WCAG contrast for every fg/bg pair the theme changes. Section 2E counts hardcoded AWT colors, section 8 detects FlatLaf, and section 7 caps at 600 asset paths. New eval `gtheme-swing`.

## 2026-11-03

- `ui-pack.sh` section 2E ranks only non-test Java files, and section 8 reports total and non-test hit counts.
- `references/repo-mode.md`: companion data or plugin repos (`ghidra-data`, `ghidra-extensions`) are out of scope.
- `gtheme.mjs preview` (`scripts/gtheme-preview.mjs`) renders a theme as an HTML mock of the Ghidra listing, decompiler, function graph, docking chrome, terminal and help page, stock beside themed, with every color resolved from its real id. Runtime `system.color.*` values are labelled assumptions. The page also lists ids the mock shows that the theme leaves at stock.

## 2026-11-12

- Removed the Ghidra test theme fixture under `examples/ghidra/`. Ghidra test theme removed 2026-11-12; Ghidra's role is analysis through REA (ghidra-via-rea). The GTheme tools (`scripts/gtheme.mjs`, `scripts/gtheme-preview.mjs`, `ui-pack.sh` section 5c) and the `gtheme-swing` eval stay.
- Ghidra-via-REA path. Repo mode packs first; Ghidra is optional and late, and only for a native the pack cannot see. Web and recovered mode run `web-extract`, sourcemap recover, and the REA JavaScript route before Ghidra on remaining natives. PDR is last. Provenance `ghidra` is allowed in PDR section 1. Section 4 paths still come from the pack or `PROVENANCE.tsv`.
- `scripts/ghidra-via-rea.mjs` calls `rea doctor` and `rea analyze` with `--provider ghidra --format json` (or projects an MCP `--from-json` result). It writes `workspace/<job>/ghidra-evidence.json`, which is gitignored, and exits non-zero when the ghidra provider is missing. It does not vendor Ghidra and does not call Ghidra's headless launcher. Cold start stays minute-scale (default deadline 330000 ms). Worked citation: `examples/ghidra-via-rea/NOTE.md`. Live proof on a named binary is still open.
