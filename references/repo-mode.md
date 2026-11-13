# Repo mode

Use this mode when the target is a local directory or a git repository URL.

## Command

From the skill root:

```bash
./scripts/ui-pack.sh <repo-dir | git-url> [output.md]
UI_PACK_REF=v2.1.0 ./scripts/ui-pack.sh https://github.com/org/repo out.md
```

`<repo-dir>` is the repository root. A `http(s)://`, `ssh://`, `git://`, or `git@host:` argument is shallow-cloned into a temp directory that is removed when the script exits. `UI_PACK_REF` picks a branch or tag; without it the default branch is used. The clone never prompts for credentials, skips Git LFS downloads, and checks symlinks out as plain files, so a repo cannot point the packer at files outside the clone. A private repo needs the same access a manual `git clone` would. The payload header records the URL, ref, and short commit hash. A live site URL is not a git URL: the clone fails with an error, and that target belongs in web mode. `output.md` is optional. A relative output path is resolved from the caller's working directory before the script enters the repo.

The payload starts by printing `references/pdr-system-prompt.md`, then a generated timestamp and the repository root name.

## Payload sections

1. **Product and brand context.** README files, web app manifests, and `package.json` found within three directory levels. Use this for product name, audience, and existing voice.
2. **Presentation coupling and style-debt telemetry.** Inline `style={...}` hotspots, files with the most hardcoded color literals, arbitrary Tailwind or CSS values, CSS custom-property definitions, and (2E) Java/Kotlin files with hardcoded AWT colors. This is the evidence for PDR sections 1 and 6.
3. **Directory tree.** Pruned layout, capped at 800 entries. Orientation only. It is not a license to name files that were not extracted.
4. **Package manifest and theme configuration.** `package.json`, `components.json`, Tailwind, PostCSS, Vite, Next, Astro, and Svelte configs, `tsconfig.json`, and files named `theme.*`, `tokens.*`, `colors.*`, or `design-tokens.*`. Files are inlined shallowest path first until the printed line budget, and the rest are listed by path only.
5. **Global stylesheets and HTML shells.** CSS, SCSS, Sass, Less, `index.html`, `app.html`, and layout entry files. Minified CSS is skipped. **5b** repeats the design-token harvest (`*theme*`, `*token*`, `*colors*`, `*palette*`, `*variables*.css`). Sections 5 and 5b share one line budget, filled shallowest path first. Deduplication suppresses files already printed in an earlier section.
   **5c** appears only when the repo has Ghidra-style `*.theme.properties` files. It is the full GTheme key catalog from `scripts/gtheme.mjs catalog`: every settable id with its default and dark default, and the exact `lookAndFeel` names the theme reader accepts.
6. **Presentation layer.** TSX, JSX, Vue, Svelte, and Astro view files. Tests, stories, declaration files, and API, server, service, util, hook, store, state, migration, and Prisma paths are excluded. Hook bodies are folded so the audit stays on markup and class names. Bodies are ranked by style-debt from section 2 (inline styles, color literals, arbitrary values) and inlined until the line budget printed in this section. Paths that do not fit are listed with no body.
7. **Static asset and font manifest.** Paths only for SVG, PNG, WebP, ICO, JPEG, GIF, and font files, capped at 600 paths with a total count. File bytes are not inlined.
8. **Injection vector hints.** Tailwind v3 `tailwind.config.*`, Tailwind v4 `@import "tailwindcss"` and `@theme` blocks, `@tailwindcss/vite`, the CSS custom-property definition count from section 2D, whether `components.json` exists, a FlatLaf dependency in Gradle or Maven files, and the count of section 2E color sites. This names the safest token injection point for PDR section 1. A missing `tailwind.config.*` does not mean Tailwind is absent.

`node_modules`, `.git`, build outputs, caches, virtualenvs, and vendored dependency folders (`vendor`, `3rdparty`, `third_party`, `ThirdParty`, `bower_components`) are pruned before listing. A file path is printed once.

Vendored code under other folder names is not pruned. The depth ordering in sections 4 and 5 puts the app's own files first, but a deep vendored file can still use leftover budget. A path under a library folder is evidence about that library, not about the product's brand.

## Java/Swing and GTheme repos

This section is presentation theming for a Java/Swing checkout (Ghidra-the-app). It is not Ghidra-the-engine. Native analysis goes through REA, in `references/ghidra-via-rea.md`, and only after this pack.

Sections 4 to 6 look for web files, so a Swing app shows little there. When section 5c is present, the deliverable for PDR section 3 is an importable `.theme` file, not a description of one:

- Set only ids from section 5c. New ids are allowed only as palette entries that other lines in the same file reference.
- Copy the `lookAndFeel` name exactly from 5c. No `[sections]`, no `[laf.property]`. The accepted prefixes are `color.`, `font.`, `icon.`, `[laf.color]`, `[laf.font]`, `[laf.icon]`, `[laf.boolean]` and `[laf.string]`.
- Fonts are `Family-STYLE-size`, for example `JetBrains Mono-PLAIN-13`.
- Integer UI properties (arcs, row heights, scrollbar width) and UI strings hardcoded in `.java` files cannot go in a theme. They belong in PDR section 6.
- Before writing the PDR, save the theme and run `node scripts/gtheme.mjs lint <repo-dir> <file.theme>`. Fix every error and warning, and quote the lint summary in PDR section 3. Contrast rows tagged `generic bg` pair a foreground with the base background and need a check in the running app, not an automatic fix.

- Render the theme with `node scripts/gtheme.mjs preview <repo-dir> <file.theme> <out.html>` and attach the HTML to the PDR. It draws the listing, decompiler, function graph, docking chrome, terminal and help page from the real ids, shows stock and themed side by side, and lists the ids the mock shows that the theme leaves at stock. Review the palette from this page, not from hex tables.
- Companion repos that ship only data or plugins, such as Ghidra's `ghidra-data` (FunctionID `.fidb` databases, a debugger `.tlb`, the GhidraDev Eclipse plugin) and `ghidra-extensions` (Python debugger glue and SARIF handlers with no Swing code), have no presentation surface. Do not pack them or cite them in the PDR. Note them only in PDR section 1 as out of scope.

## Allowed claims

File-path component blueprints and token injection points are allowed when the path appears in this payload. PDR section 4 maps those paths to token changes and does not change props or logic. Do not invent a path the extractor did not print.

## Native binaries the pack cannot see

`ui-pack.sh` runs first. It reads source and theme files. It does not decompile native executables or libraries.

When a native binary in the tree has no source the pack printed, Ghidra-through-REA is optional and late. Read `references/ghidra-via-rea.md`. Write evidence only to `workspace/<job>/ghidra-evidence.json`. Cite provenance `ghidra` in PDR section 1. Do not add PDR section 4 paths from decompiler text.

Section 5c and `scripts/gtheme.mjs` stay the theming path. They do not run Ghidra.
