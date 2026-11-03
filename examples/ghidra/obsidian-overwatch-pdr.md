# Obsidian Overwatch: Ghidra UI Re-Skin PDR

**Target:** `NationalSecurityAgency/ghidra` main @ `251f3603` (Ghidra 12.3, `Ghidra/application.properties`)
**Evidence:** `scripts/ui-pack.sh` on a full shallow clone (pack exit 0), and `scripts/gtheme.mjs lint` on the shipped theme (exit 0: 0 errors, 0 warnings, 0 notes).
**Visual preview:** `examples/ghidra/obsidian-overwatch-preview.html` shows stock and themed side by side, rendered from the real ids (`node scripts/gtheme.mjs preview`).
**Deliverable:** `examples/ghidra/obsidian-overwatch.theme`, a user theme that imports through **Edit > Theme > Import...** (`Ghidra/Framework/Project/src/main/java/ghidra/app/plugin/gui/ThemeManagerPlugin.java:72`). Applying it needs no rebuild and no code change.
**Status:** Ready for review. The deliverable is this PDR plus the theme file, which section 3.3 inlines. Sections 4b and 6 need a source fork. The theme was linted, not checked in a running Ghidra. For an installed release, re-lint against that tag first (`UI_PACK_REF=<tag>`), because some ids, such as the terminal and help ids, may not exist on older tags.

---

## 1. Repository reconnaissance and surface audit

### Stack telemetry

| Fact | Evidence |
|---|---|
| Java Swing desktop app; no web frontend | Pack sections 2A–2D are empty. Section 5 holds only help and doc CSS. |
| FlatLaf 3.5.4 | `Ghidra/Framework/Gui/build.gradle:29` (`api 'com.formdev:flatlaf:3.5.4'`) |
| GTheme token system: 34 `*.theme.properties` files with `[Defaults]`, `[Dark Defaults]` and per-LaF sections | Pack section 5c (1,732-line catalog) |
| Valid `lookAndFeel` names | Metal, Nimbus, GTK+, CDE/Motif, Flat Light, Flat Dark, Windows, Windows Classic, Mac OS X (from `LafType.java`) |
| Theme reader | `Ghidra/Framework/Gui/src/main/java/generic/theme/ThemePropertyFileReader.java`. A section inside a user theme is an error, and an unknown lookAndFeel stops the load. |
| Hardcoded Java colors | 270 grep hits, 86 outside test directories (pack section 2E). Most are theme plumbing (`ColorUtils`, `WebColors`, `GColor`) or false positives (`RedBlackTree` RED/BLACK, the `VtHandler` ANSI enum names). |

### Presentation decoupling

Decoupling is high. Nearly every rendered color reads a `GColor` id, so one theme file can repaint the listing, decompiler, function graph, byte viewer, terminal, tables, trees, docking headers and the JavaHelp pages. Five things are out of the theme's reach:

1. **FlatLaf geometry.** Corner arcs, scrollbar width and row heights are integer UI properties. A theme accepts only color, font, icon, boolean and string values, and Ghidra sets no geometry itself. The only FlatLaf override in code is `Tree.showDefaultIcons` (`FlatLookAndFeelManager.java:45`).
2. **Help table header text.** `color.fg.help.selector.th` actually recolors the header *background* (see 4a), so the `gray` text cannot be themed.
3. **Help typography.** `DefaultStyle.css` and `DarkStyle.css` hardcode `times new roman` and `courier new`.
4. **Splash image.** `InfoPanel.java:46` loads the literal `images/GHIDRA_Splash.png`, not an icon id.
5. **Taint highlighter.** `TaintCTokenHighlighterPalette.java:29` uses a literal `new Color(192, 192, 192)`.

### Safest injection vector

Use a user `.theme` file whose header is `lookAndFeel = Flat Dark` and `useDarkDefaults = true`. It inherits the 34 files' `[Defaults]`, `[Dark Defaults]` and `[Flat Dark]` layers and overrides 117 ids. It is reversible from the Switch dialog and needs nothing compiled.

### Out of scope

- `NationalSecurityAgency/ghidra-data` holds FunctionID `.fidb` databases, `dbgmodel.tlb`, GhidraDev jars and a SARIF jar.
- `NationalSecurityAgency/ghidra-extensions` holds Python debugger glue and SARIF handlers.

Neither repo has a presentation surface.

---

## 2. Brand identity and positioning

**Scope note.** Ghidra is the NSA's Apache-2.0 reverse-engineering suite. This PDR is a *theme*, not a rebrand: the product name, logos and About text stay. "Obsidian Overwatch" names the theme only.

**Thesis.** Long sessions in a disassembler punish glare and reward fast pattern recognition. Obsidian Overwatch gives each semantic class one hue and holds the background near black, so a reader notices a change in hue before reading the word:

| Hue | Meaning |
|---|---|
| Cyan | Navigation and labels |
| Blue | Functions and calls |
| Rose | Keywords and overrides |
| Amber | Registers and parameters |
| Lime | Constants |
| Violet | Plate comments and globals |
| Muted slate | Addresses and bytes |

**ICP.** Malware analysts, vulnerability researchers and CTF players who keep Ghidra open for 6+ hours. The emotional hook is *control*: the listing reads like a calm instrument panel, not a wall of text.

### Verbal identity and microcopy matrix

UI strings are Java literals and cannot ship in a theme. The upgrades below are advisory and folded into proposal 6.5.

| Surface | Current string | Source | Proposed |
|---|---|---|---|
| Decompiler, empty | `No Function` | `Ghidra/Features/Decompiler/src/main/java/ghidra/app/decompiler/component/DecompilerController.java:95` | `No function at cursor. Click inside a function body.` |
| Decompiler title | `No Function` | `.../plugin/core/decompile/DecompilerProvider.java:824` | `Decompiler: no function` |
| Call tree root | `No Function` | `Ghidra/Features/Base/src/main/java/ghidra/app/plugin/core/calltree/CallTreeProvider.java:1352` | `No function selected` |
| Function tags | `No Function Selected` | `.../plugin/core/function/tags/TargetTagsPanel.java:54` | unchanged (already clear) |
| Listing a11y | `No program open` | `.../app/util/viewer/field/ListingFieldDescriptionProvider.java:29` | `No program open. Use File > Open.` |

---

## 3. Visual design system and token architecture

The token layer is GTheme, not CSS. Fluid `clamp()` type and CSS motion curves do not apply to Swing, and FlatLaf animation is not exposed through themes.

### 3.1 Palette and contrast (WCAG 2.x relative luminance)

| Token | Hex | on void `#0B0D10` (listing, decompiler) | on surface `#101318` (panels) | on selection `#0F2942` |
|---|---|---|---|---|
| text | `#E2E8F0` | 15.78 | 15.10 | 12.03 |
| text.secondary | `#A3AFC2` | 8.77 | 8.39 | 6.69 |
| text.muted | `#94A3B8` | 7.59 | 7.26 | 5.78 |
| text.disabled | `#64748B` | 4.09 | 3.91 | 3.12 |
| cyan | `#38BDF8` | 9.08 | 8.69 | 6.92 |
| blue | `#60A5FA` | 7.65 | 7.32 | 5.83 |
| teal | `#2DD4BF` | 10.45 | 10.00 | 7.97 |
| amber | `#FBBF24` | 11.66 | 11.15 | 8.88 |
| rose | `#F472B6` | 7.35 | 7.03 | 5.60 |
| lime | `#A3E635` | 12.90 | 12.34 | 9.83 |
| crimson | `#FB7185` | 7.23 | 6.91 | 5.51 |
| violet | `#C084FC` | 7.36 | 7.04 | 5.61 |
| graphic.dim (non-text) | `#5B6577` | 3.31 | 3.17 | 2.52 |

**Claim:**

- Every non-disabled text token is **AAA (≥7:1) on the canvas**.
- On selection, every non-disabled text token is **AA (≥4.5:1), not AAA**.
- Disabled text is exempt under WCAG 1.4.3.
- `graphic.dim` (inactive flow arrows, the unfocused cursor) meets the 3:1 non-text rule on the canvas but drops to 2.52 on a selected row. Check that in the app.

There is no light variant. A light theme would be a second `.theme` file with `lookAndFeel = Flat Light` and `useDarkDefaults = false`.

### 3.2 Typography

| Id | Value | Note |
|---|---|---|
| `font.monospaced` | `JetBrains Mono-PLAIN-13` (**commented out**) | Java substitutes the proportional Dialog font for a missing family, which breaks listing columns. Install the font, then uncomment. Ghidra's default is `monospaced-plain-12`. |
| `font.listing.header`, `font.byteviewer.header`, `font.byteviewer.status` | `Inter-PLAIN-11` | If Inter is missing, the fallback to Dialog is harmless for headers. |

`font.listing.base` and `font.decompiler` already point at `font.monospaced`, so the single uncommented line restyles both.

### 3.3 Shipped theme file (lint clean)

The importable file is `examples/ghidra/obsidian-overwatch.theme`, 117 ids, inlined here verbatim:

```properties
# Obsidian Overwatch for Ghidra (GTheme). Every id below exists in Ghidra main 251f360 *.theme.properties,
# except the color.palette.obsidian.* ids, which this file defines and references.
# Validate: node scripts/gtheme.mjs lint <ghidra-checkout> examples/ghidra/obsidian-overwatch.theme
# Install: Edit > Theme > Import, or copy to <user settings dir>/themes/ and pick it in Edit > Theme > Switch.
# Java substitutes the proportional Dialog font for any family that is not installed. Inter falls back harmlessly,
# but a missing monospaced family breaks listing alignment, so font.monospaced is left commented out.
# Install JetBrains Mono, then uncomment that line.
name = Obsidian Overwatch
lookAndFeel = Flat Dark
useDarkDefaults = true

color.palette.obsidian.void = #0B0D10
color.palette.obsidian.surface = #101318
color.palette.obsidian.elevated = #161A22
color.palette.obsidian.header = #1E2530
color.palette.obsidian.border = #222834
color.palette.obsidian.currentline = #131820
color.palette.obsidian.selection = #1E293B
color.palette.obsidian.highlight = #0F2942
color.palette.obsidian.text = #E2E8F0
color.palette.obsidian.text.secondary = #A3AFC2
color.palette.obsidian.text.muted = #94A3B8
color.palette.obsidian.text.disabled = #64748B
color.palette.obsidian.cyan = #38BDF8
color.palette.obsidian.blue = #60A5FA
color.palette.obsidian.teal = #2DD4BF
color.palette.obsidian.amber = #FBBF24
color.palette.obsidian.rose = #F472B6
color.palette.obsidian.lime = #A3E635
color.palette.obsidian.crimson = #FB7185
color.palette.obsidian.violet = #C084FC
color.palette.obsidian.graphic.dim = #5B6577

color.bg = color.palette.obsidian.surface
color.fg = color.palette.obsidian.text
color.fg.disabled = color.palette.obsidian.text.disabled
color.fg.error = color.palette.obsidian.crimson
color.bg.header.active = color.palette.obsidian.header
color.fg.header.active = color.palette.obsidian.cyan
color.bg.header.inactive = color.palette.obsidian.elevated
color.fg.header.inactive = color.palette.obsidian.text.muted
color.bg.table.row = color.palette.obsidian.surface
color.bg.table.row.alt = #0E1116
color.bg.table.grid = color.palette.obsidian.border
color.fg.table.uneditable.unselected = color.palette.obsidian.text.muted
color.bg.tree = color.palette.obsidian.surface
color.bg.tree.selected = color.palette.obsidian.selection
color.fg.tree.selected = color.palette.obsidian.text
color.bg.selection = color.palette.obsidian.highlight
color.bg.highlight = #2A2415
color.bg.currentline = color.palette.obsidian.currentline
color.cursor.focused = color.palette.obsidian.cyan
color.cursor.unfocused = color.palette.obsidian.graphic.dim
color.border.bevel.highlight = color.palette.obsidian.border
color.border.bevel.shadow = color.palette.obsidian.border

color.bg.listing = color.palette.obsidian.void
color.fg.listing.address = color.palette.obsidian.text.muted
color.fg.listing.bytes = color.palette.obsidian.text.muted
color.fg.listing.mnemonic = color.palette.obsidian.text
color.fg.listing.mnemonic.override = color.palette.obsidian.rose
color.fg.listing.mnemonic.unimplemented = color.palette.obsidian.crimson
color.fg.listing.register = color.palette.obsidian.amber
color.fg.listing.constant = color.palette.obsidian.lime
color.fg.listing.label.local = color.palette.obsidian.cyan
color.fg.listing.label.primary = color.palette.obsidian.blue
color.fg.listing.label.non.primary = color.palette.obsidian.text.secondary
color.fg.listing.label.unreferenced = color.palette.obsidian.text.muted
color.fg.listing.function.name = color.palette.obsidian.blue
color.fg.listing.function.param = color.palette.obsidian.text
color.fg.listing.function.param.custom = color.palette.obsidian.violet
color.fg.listing.function.return.type = color.palette.obsidian.teal
color.fg.listing.function.variable = color.palette.obsidian.violet
color.fg.listing.comment.eol = color.palette.obsidian.text.muted
color.fg.listing.comment.auto = color.palette.obsidian.text.muted
color.fg.listing.comment.plate = color.palette.obsidian.violet
color.fg.listing.comment.pre = color.palette.obsidian.text.secondary
color.fg.listing.comment.post = color.palette.obsidian.text.secondary
color.fg.listing.comment.repeatable = color.palette.obsidian.cyan
color.fg.listing.comment.ref.repeatable = color.palette.obsidian.cyan
color.fg.listing.xref = color.palette.obsidian.teal
color.fg.listing.xref.read = color.palette.obsidian.blue
color.fg.listing.xref.write = color.palette.obsidian.rose
color.fg.listing.underline = color.palette.obsidian.cyan
color.fg.listing.block.start = color.palette.obsidian.text.secondary
color.fg.listing.flow.arrow.active = color.palette.obsidian.cyan
color.fg.listing.flow.arrow.inactive = color.palette.obsidian.graphic.dim
color.fg.listing.flow.arrow.selected = color.palette.obsidian.amber

color.bg.decompiler = color.palette.obsidian.void
color.fg.decompiler = color.palette.obsidian.text
color.fg.decompiler.keyword = color.palette.obsidian.rose
color.fg.decompiler.type = color.palette.obsidian.teal
color.fg.decompiler.variable = color.palette.obsidian.text
color.fg.decompiler.parameter = color.palette.obsidian.amber
color.fg.decompiler.global = color.palette.obsidian.violet
color.fg.decompiler.constant = color.palette.obsidian.lime
color.fg.decompiler.comment = color.palette.obsidian.text.muted
color.fg.decompiler.error = color.palette.obsidian.crimson
color.fg.decompiler.special = color.palette.obsidian.crimson
color.fg.decompiler.external.function = color.palette.obsidian.blue
color.bg.decompiler.current.variable = #172B44
color.bg.decompiler.highlights.middle.mouse = #2E2514

color.bg.byteviewer = color.palette.obsidian.void

color.bg.plugin.functiongraph = color.palette.obsidian.void
color.fg.plugin.functiongraph.label.non.picked = color.palette.obsidian.text.muted
color.bg.plugin.functiongraph.edge.jump.conditional = color.palette.obsidian.lime
color.bg.plugin.functiongraph.edge.jump.unconditional = color.palette.obsidian.blue
color.bg.plugin.functiongraph.edge.fall.through = color.palette.obsidian.text.muted
color.bg.plugin.functiongraph.edge.jump.conditional.highlight = #D9F99D
color.bg.plugin.functiongraph.edge.jump.unconditional.highlight = #BFDBFE
color.bg.plugin.functiongraph.edge.fall.through.highlight = color.palette.obsidian.text

color.bg.plugin.terminal = color.palette.obsidian.void
color.fg.plugin.terminal = color.palette.obsidian.text
color.fg.plugin.terminal.normal.blue = color.palette.obsidian.blue
color.fg.plugin.terminal.dim.blue = color.palette.obsidian.blue
color.fg.plugin.terminal.bright.blue = #93C5FD
color.fg.plugin.terminal.normal.red = color.palette.obsidian.crimson
color.fg.plugin.terminal.dim.red = color.palette.obsidian.crimson

color.fg.help.selector.h1 = color.palette.obsidian.cyan
color.fg.help.selector.h2 = color.palette.obsidian.blue
color.fg.help.selector.h3 = color.palette.obsidian.rose
color.fg.help.selector.code = color.palette.obsidian.text.secondary
color.fg.help.selector.code.path = color.palette.obsidian.cyan
color.fg.help.selector.p.provided.by.plugin = color.palette.obsidian.text.muted
color.fg.help.selector.p.related.topic = color.palette.obsidian.violet
# GHelpHTMLEditorKit replaces the first "color:" in a rule, which for th is background-color. This id is the header cell background.
# The th text stays the stylesheet's gray (#808080), which reaches 4.91:1 only on void.
color.fg.help.selector.th = color.palette.obsidian.void

# font.monospaced = JetBrains Mono-PLAIN-13
font.listing.header = Inter-PLAIN-11
font.byteviewer.header = Inter-PLAIN-11
font.byteviewer.status = Inter-PLAIN-11

[laf.color]Table.selectionInactiveBackground = color.palette.obsidian.selection
```

Lint output against `251f3603`:

```text
Theme: Obsidian Overwatch | lookAndFeel: Flat Dark | useDarkDefaults: true
Ids set: 117. Repo theme files: 34.
ERRORS: 0
WARNINGS: 0
NOTES: 0
Contrast: 149 fg/bg pairs changed by this theme.
Below 4.5:1 (fails WCAG AA): 13
4.5 to 7:1 (AA, not AAA): 24
```

**Triage of the 13 rows below AA** (none blocks shipping):

| Rows | Why it is acceptable |
|---|---|
| 8 inherited Ghidra dark defaults paired with the generic `color.bg` (`debugger.plugin.objects.*`, `debugger.value.*.selected`, `options.keybindings.table.unregistered`, `plugin.interpreter.renderer.color.standard.8`, `pluginpanel.details.novalue`) | These are Ghidra's own values, and the lint paired them with a background that may not be the real one. Check them in the app. |
| `color.fg.disabled` at 3.91 | Disabled controls are WCAG-exempt. |
| `color.fg.help.selector.th` at 1.21 | False positive: this id is a background (see 4a). |
| `color.fg.listing.flow.arrow.inactive` at 3.31 | Non-text graphic; passes 3:1. |
| `terminal.normal.black` and `terminal.dim.black` at 1.08 | ANSI black on a black terminal is conventional, and the same is true on stock Ghidra. |

The 24 AA-not-AAA rows are mostly Ghidra's inherited error red (6.91) on the generic background, plus terminal ANSI magenta and red at 4.89–6.39.

---

## 4. Component re-skin blueprint

### 4a. Through the theme (no code)

Each row maps ids in the shipped theme to the repo file that defines their defaults.

| Surface | Defaults file | Ids set | What changes |
|---|---|---|---|
| Listing | `Ghidra/Features/Base/data/base.listing.theme.properties` | 33 | Void canvas; muted addresses and bytes; amber registers; lime constants; cyan and blue labels and functions; violet plate comments; cyan active, dim inactive and amber selected flow arrows; Inter header font |
| Global chrome, tables, trees | `Ghidra/Framework/Gui/data/gui.theme.properties` | 14 (one is `[laf.color]`) | Surface `#101318`, alternating rows `#0E1116`, border-colored grid, selected tree rows, crimson error text, and `[laf.color]Table.selectionInactiveBackground` (Flat Dark default `#0B4D4D`) changed to `#1E293B` |
| Decompiler | `Ghidra/Features/Decompiler/data/decompiler.theme.properties` | 14 | Rose keywords, teal types, amber parameters, violet globals, lime constants, muted comments; current-variable fill `#172B44`; middle-click highlight `#2E2514` |
| Docking headers and selection | `Ghidra/Framework/Docking/data/docking.theme.properties` | 9 | Active header `#1E2530` with cyan title, inactive header elevated with muted title, selection `#0F2942`, cursors, bevel borders |
| Function graph | `Ghidra/Features/FunctionGraph/data/functiongraph.theme.properties` | 8 | Void canvas, lime conditional, blue unconditional, muted fall-through edges, lighter highlight variants. Edges are set on `color.bg.plugin.functiongraph.edge.*`, not the shared `color.flowtype.*`. |
| Help pages | `Ghidra/Framework/Help/data/help.theme.properties` | 8 | Headings h1 cyan, h2 blue, h3 rose; code text.secondary; code.path cyan; related topics violet. `GHelpHTMLEditorKit.java:72-80` rewrites the CSS `color:` declarations to these ids at load time. |
| Terminal | `Ghidra/Features/Base/data/base.theme.properties` | 7 | Void background, text foreground, ANSI blue to `#60A5FA` / `#93C5FD`, ANSI red to crimson. Stock ANSI blue `rgb(73,46,255)` measures 2.89:1 on the new background. |
| Byte viewer | `Ghidra/Features/ByteViewer/data/byteviewer.theme.properties` | 3 | Void canvas, Inter header and status fonts |

**Help `th` quirk.** `GHelpHTMLEditorKit.changeColor` replaces only the first match of `(color:\s*#{0,1}\w+;)` in a rule. In `th { ... background-color: #EDF3FE; color: gray;}`, that first match sits inside `background-color`. So `color.fg.help.selector.th` sets the header cell background, and the theme sets it to void, where the stylesheet's `gray` text reaches 4.91:1.

### 4b. Static asset swaps (needs a source fork and rebuild; no logic change)

| Asset | Path | Swap |
|---|---|---|
| Help typography | `Ghidra/Framework/Help/src/main/resources/help/shared/DarkStyle.css` lines 46–48, 82, 90–91 | `times new roman` to Inter, `courier new` to JetBrains Mono. Keep `px` and `pt` sizes (JavaHelp rejects other units, per the file's header). |
| Splash | `Ghidra/Features/Base/src/main/resources/images/GHIDRA_Splash.png` | Keep the dimensions. Tint the backdrop toward `#0B0D10` only if NSA branding is preserved. |

---

## 5. Implementation roadmap

| Phase | Work | Gate |
|---|---|---|
| 1. Token injection | Install JetBrains Mono and Inter. Import `obsidian-overwatch.theme` (Edit > Theme > Import...), then optionally uncomment `font.monospaced`. | `node scripts/gtheme.mjs lint <ghidra> obsidian-overwatch.theme` exits 0 |
| 2. Global surfaces | Walk CodeBrowser, Decompiler, Function Graph, Byte Viewer, Terminal, Help, the Project window and the Debugger. Use **Edit > Theme > Configure** to inspect any surface that still looks stock. | No light-theme leftovers |
| 3. Atomic restyling | Tune the 8 generic-bg debugger and options rows in place and re-lint. Decide whether selected-row flow arrows (2.52:1) need a brighter `graphic.dim`. | 0 lint errors and warnings; flagged rows checked by eye |
| 4. Visual QA | Screenshot each surface at 100% and 200% HiDPI with listing column alignment checked. Optionally fork for 4b and section 6. | Review sign-off |

---

## 6. Quarantined code-change proposals (4 of 5 used, plus one advisory)

| # | Target | Change | Why | Regression risk |
|---|---|---|---|---|
| 6.1 | `Ghidra/Framework/Gui/src/main/java/generic/theme/laf/FlatLookAndFeelManager.java:45` (`fixupLookAndFeelIssues`) | Add `UIManager.put` for `Component.arc`, `Button.arc`, `ScrollBar.width` and `Table.rowHeight`. Better: register a FlatLaf defaults source so these live in a properties file. | GTheme cannot carry integers, so geometry is the one part of the brand a theme cannot reach. | **Medium.** Row height changes table density across every provider; screenshot-test the Symbol and Function tables. |
| 6.2 | `Ghidra/Framework/Help/src/main/java/help/GHelpHTMLEditorKit.java:82` | Anchor `COLOR_PATTERN` to a bare property, e.g. `(?<![-\w])color:\s*#?\w+;`, and add a separate `color.bg.help.selector.th`. | Fixes the `th` id recoloring a background, which also affects stock themes. | **Low.** Affects help rendering only, but no test covers `GHelpHTMLEditorKit`, so add one for the `th` rule. |
| 6.3 | `Ghidra/Features/DecompilerDependent/src/main/java/ghidra/app/plugin/core/decompiler/taint/TaintCTokenHighlighterPalette.java:29` | Replace `new Color(192, 192, 192)` with a `GColor` id defined in `decompiler.dependent.theme.properties`. | The uninitialized-taint gray is the only decompiler color a theme cannot reach. | **Low.** |
| 6.4 | `Ghidra/Features/Base/src/main/java/ghidra/framework/main/InfoPanel.java:46` | Load the splash through an icon id (e.g. `icon.base.splash`) instead of the literal path. | Lets a theme swap the splash without a fork. | **Low.** |
| 6.5 (advisory) | Strings in the section 2 matrix | Replace the `No Function` empty states with actionable copy. | Empty decompiler panes are the most-seen idle state. | **Low.** No test asserts on `"No Function"` at `251f3603`. |
