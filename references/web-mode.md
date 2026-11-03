# Web mode

Use this mode for a live URL, a minified bundle, or any target that has no source tree. Do not run `scripts/ui-pack.sh` against a URL.

## Extraction surface

Capture only what the running page exposes:

- DOM structure, visible text, and landmark regions
- Computed styles, custom properties, font stacks, and color values
- Network responses that are actually fetched (stylesheets, font files, image URLs)
- Optional Ghidra or other reverse-engineering artifacts, and only when those artifacts are already in hand

Run `./scripts/web-extract.sh <url> [output.md]` first. It reports landmarks, custom properties, utility and hashed class signatures, canvas and SVG counts, inline SVG fill/stroke literals, and shadow DOM markers. The `Capture:` line says how the page was fetched. Playwright is pinned in the skill's own `package.json`. The script loads it from the skill's `node_modules`, so it works from any directory. It renders the page, waits for `load` and up to 8 seconds of network idle, and reads live stylesheets. If `node_modules` or the Chromium headless shell is missing, run `npm install && npx playwright install --only-shell chromium` in the skill folder. Without them the script falls back to curl, which sees only the server HTML and linked CSS. A client-rendered SPA comes back nearly empty under curl, so fill the gap with the browser tools and paste that evidence into the working notes. Absence of a capture is not permission to guess the app's source layout.

Section 5 of the payload probes every loaded script for a source map. A `recoverable` row means the original sources can be rebuilt: switch to `references/recovered-mode.md` before writing PDR section 4.

## Claim strength

Runtime injection only. State where a token, stylesheet, or attribute can be applied in the live page. Do not describe a repository layout.

## File paths

Do not emit PDR section 4 file-path blueprints unless real source files appear. A URL, a bundle name, a React display name, or a source map that you did not open is not a source file. If real source files are obtained later, switch those files to repo mode and cite only paths the extractor printed.

## Interceptors

Any userscript, extension, proxy, or injected stylesheet must include one sentence on its attachment method. Example: "Attach as a document-start userscript on this origin that appends one style element to `documentElement`." Do not specify an attachment method you cannot name.
