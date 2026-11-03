---
name: ui-reskin-pdr
description: >
  Write a Brand Identity and UI re-skin Preliminary Design Review from a local
  frontend repo or a live URL. Use when the user asks for a UI re-skin, a PDR,
  a brand reskin, a design-token restyle, or to pack a repo's presentation
  surface. Repo mode runs scripts/ui-pack.sh. Web mode refuses invented file paths.
type: workflow
---

# UI re-skin PDR

Author the Preliminary Design Review defined in `references/pdr-system-prompt.md`. Detect the target before writing.

## 1. Detect the target

- A local directory or a git repository URL (a GitHub, GitLab, or Bitbucket repo page, a `.git` URL, or `git@host:org/repo`) is **repo mode**. Read `references/repo-mode.md`.
- A live site URL, a minified bundle, or no source tree is **web mode**. Read `references/web-mode.md`.
- Web mode becomes **recovered mode** when `web-extract.sh` section 5 shows a `recoverable` source map, or when the target is an Electron or app bundle that the `reverse-engineer-anything` (REA) skill can triage. Read `references/recovered-mode.md`.

When a checkout and a URL are both present, file paths come only from repo mode. The URL supplies runtime evidence.

## 2. Shared constraints

Do not rewrite business logic, state, API contracts, or data flow. Visual changes go through theme layers, design tokens, typography, and static asset swaps. At most five functional suggestions are allowed, and they belong only in PDR section 6. Name a source path only when a real file was extracted. A URL is not a source tree.

## 3. Branch

Repo mode runs `./scripts/ui-pack.sh <repo-dir | git-url> [output.md]` and writes the six-part PDR from that payload. When the payload has section 5c (a Java/Swing GTheme repo), PDR section 3 ships an importable `.theme` file that passes `node scripts/gtheme.mjs lint`, plus a rendered mock from `node scripts/gtheme.mjs preview <repo> <file.theme> <out.html>` so reviewers judge colors they can see, not hex values.

Web mode captures DOM, computed styles, network, and any real reverse-engineering artifacts. It refuses invented paths. PDR section 4 stays empty unless real source files were obtained. Each interceptor names its attachment method in one sentence.

Recovered mode rebuilds the shipped sources with `scripts/sourcemap-probe.mjs --recover`, packs them with `ui-pack.sh`, and tags every section 4 path with its provenance.
