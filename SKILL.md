---
name: ui-reskin-pdr
description: >
  Write a Brand Identity and UI re-skin Preliminary Design Review from a local
  frontend repo or a live URL. Use when the user asks for a UI re-skin, a PDR,
  a brand reskin, a design-token restyle, or to pack a repo's presentation
  surface. A high-level re-skin of a cloned repo runs scripts/inventory.mjs
  and writes PDR.md outside that repo. The six-part PDR runs scripts/ui-pack.sh.
  Web mode refuses invented file paths. Native binaries the pack cannot see
  go through REA with the Ghidra provider after the pack or the JavaScript
  route. That path is not the GTheme Swing theme tools.
type: workflow
---

# UI re-skin PDR

Author the Preliminary Design Review defined in `references/pdr-system-prompt.md`. Detect the target before writing.

## 1. Detect the target

- A local directory or a git repository URL (a GitHub, GitLab, or Bitbucket repo page, a `.git` URL, or `git@host:org/repo`) is **repo mode**. Read `references/repo-mode.md`.
- A live site URL, a minified bundle, or no source tree is **web mode**. Read `references/web-mode.md`.
- Web mode becomes **recovered mode** when `web-extract.sh` section 5 shows a `recoverable` source map, or when the target is an Electron or app bundle that the `reverse-engineer-anything` (REA) skill can triage. Read `references/recovered-mode.md`.

When a checkout and a URL are both present, file paths come only from repo mode. The URL supplies runtime evidence.

Order after classification:

1. Repo: `./scripts/ui-pack.sh` first. Ghidra through REA is optional and later, and only for a native binary the pack cannot see. Read `references/ghidra-via-rea.md`.
2. Web: `./scripts/web-extract.sh`, then sourcemap recover and `ui-pack.sh` when section 5 is `recoverable`. Electron, ASAR, and other packages take the REA JavaScript route in `references/recovered-mode.md` before any Ghidra step. Ghidra then runs only on natives that route leaves over.
3. Write the PDR last, from the pack, the runtime capture, and optional Ghidra evidence.

GTheme (`scripts/gtheme.mjs`, pack section 5c) themes a Java/Swing checkout. It is not the Ghidra analysis path.

## 2. Shared constraints

Do not rewrite business logic, state, API contracts, or data flow. Visual changes go through theme layers, design tokens, typography, and static asset swaps. At most five functional suggestions are allowed, and they belong only in PDR section 6. Name a source path only when a real file was extracted. A URL is not a source tree.

## 3. Branch

Repo mode runs `./scripts/ui-pack.sh <repo-dir | git-url> [output.md]` and writes the six-part PDR from that payload. When the payload has section 5c (a Java/Swing GTheme repo), PDR section 3 ships an importable `.theme` file that passes `node scripts/gtheme.mjs lint`, plus a rendered mock from `node scripts/gtheme.mjs preview <repo> <file.theme> <out.html>` so reviewers judge colors they can see, not hex values.

Web mode captures DOM, computed styles, network, and any real reverse-engineering artifacts. It refuses invented paths. PDR section 4 stays empty unless real source files were obtained. Each interceptor names its attachment method in one sentence.

Recovered mode rebuilds the shipped sources with `scripts/sourcemap-probe.mjs --recover`, packs them with `ui-pack.sh`, and tags every section 4 path with its provenance. A later Ghidra evidence file may be cited in PDR section 1 as provenance `ghidra`. It does not add section 4 paths.

## 4. High-level re-skin

Use this section when the ask is a high-level or short re-skin of a local checkout: a token-change table, before and after for the main screens, and a swap list of only the files that must be edited. Do not use it for the six-part brand PDR, a live URL, a GTheme repo, or a native binary that needs Ghidra through REA. Those stay in section 3 and section 5.

From the skill root:

```bash
node scripts/inventory.mjs <repo-dir> <output-dir> [--cap 40]
```

`<output-dir>` must resolve outside `<repo-dir>`. The script exits 2 and writes nothing if it does not. It only reads the target. It does not use the network. It writes `<output-dir>/inventory.json` and does not write `PDR.md`.

Read that `inventory.json`, `vendor/design-taste/00-taste-rules.md`, and `vendor/design-taste/sources.json`. Apply the taste rules without pasting them into the PDR. Write `<output-dir>/PDR.md`.

### PDR.md

1. Header: product, repo path, commit, framework, and styling system, all from the inventory.
2. `## Token changes`. One row each for color, type, spacing, radius, and motion. Columns: Token, Before, After, Files. Before is an inventory token value, or "none in inventory" when that bucket is empty. Files are inventory paths.
3. `## Main screens`. For each primary route, the route path, the route file, `Before:`, and `After:`. A route that only redirects gets one line and no invented layout.
4. `## Swap list`. Only files that themselves must be edited. A component that merely consumes a variable changed in a stylesheet does not get a row. Columns: Component, File, Imports, Change, Source. No full component-mapping table.

### Sources

A swap source must have `status` `recommend` or `demo-only` in `sources.json`, and its name must not contain `Design Atlas`. Never cite a source whose status is `avoid`. Do not cite `offer-optional` or any other status. `demo-only` is a throwaway demo scaffold, not the real build. When no allowed source is actually the replacement, write `no strong match`.

### Paths and cap

Cite a file only when it is `components[].file`, `routes[].file`, or a token or evidence `file` in `inventory.json`. The script keeps the top `--cap` components by direct import count (default 40) and drops the rest from the inventory. Do not name a dropped component. Import count is direct importers, not transitive, and test files are not importers.

### Read-only

Do not create, edit, or commit files inside the target repo. `git status` there after the run must match what it was before.

Before finishing, run:

```bash
node scripts/check-pdr.mjs <output-dir>/PDR.md <output-dir>/inventory.json --repo <repo-dir>
```

Fix every failure. The checker rejects an output inside the target, a path missing from the inventory, a missing token row, a swap import count that disagrees with the inventory, and a source that is not `recommend` or `demo-only`.

## 5. Ghidra through REA

Use this section only after the pack or the JavaScript route, and only for a native binary that surface did not explain. Read `references/ghidra-via-rea.md`. The worked citation is `examples/ghidra-via-rea/NOTE.md`.

Prefer the REA MCP server: `REA_ANALYSIS_PROVIDER=ghidra`, or `open_binary` with `provider_id: "ghidra"`. The CLI fallback is `rea analyze <binary> --provider ghidra --format json`. REA is the long-lived entry. Ghidra runs as the headless subprocess REA spawns for that provider. Cold start is minute-scale. The default provider startup deadline is 330000 ms. `open_binary` selects the target and does not wait; the first Ghidra-backed query starts import and auto-analysis.

The wrapper calls that CLI and writes the evidence file outside the target:

```bash
node scripts/ghidra-via-rea.mjs <binary> --job <job>
```

Output is `workspace/<job>/ghidra-evidence.json`. `workspace/` is gitignored. The script exits non-zero when the ghidra provider is missing and writes nothing. Pass `--from-json` when an MCP result is already in hand so the import is not run twice.

PDR section 1 may cite provenance `ghidra` for that file. PDR section 4 paths still come only from the pack or from recovered source. Do not invent them from decompiler text. Do not install Ghidra from this skill. A live run on a named binary is a separate step.
