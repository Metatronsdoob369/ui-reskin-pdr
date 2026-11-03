// gtheme-preview.mjs - Renders a GTheme file as an HTML mock of Ghidra surfaces, stock beside themed.
// Every mock color is looked up by the real theme id through the same layering Ghidra uses
// ([Defaults], then [Dark Defaults] when useDarkDefaults is true, then the LaF section, then the theme).
// Browser fonts approximate Java fonts; contrast numbers come from the lint, not the browser.

const esc = s => String(s).replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));

function cssResolver(map, { typeOf, refId, parseColor }) {
  return function resolve(id, seen = new Set()) {
    if (seen.has(id) || !map.has(id)) return null;
    seen.add(id);
    const v = map.get(id).trim();
    if (typeOf(v)) return resolve(refId(v), seen);
    if (/^rgba\(/i.test(v)) return v;
    const rgb = parseColor(v);
    const alpha = v.toLowerCase().match(/^(?:#|0x)[0-9a-f]{6}([0-9a-f]{2})$/);
    if (rgb && alpha) return `rgba(${rgb.join(",")},${(parseInt(alpha[1], 16) / 255).toFixed(3)})`;
    if (rgb) return `rgb(${rgb.join(",")})`;
    if (/^[a-z]+$/i.test(v)) return v.toLowerCase();
    return null;
  };
}

function fontResolver(map, { typeOf, refId }) {
  return function resolve(id, seen = new Set()) {
    if (seen.has(id) || !map.has(id)) return null;
    seen.add(id);
    const v = map.get(id).trim();
    if (typeOf(v)) return resolve(refId(v), seen);
    const m = v.replace(/^\(|\)$/g, "").match(/^(.+)-(plain|bold|italic|bolditalic)-(\d+)$/i);
    if (!m) return null;
    const fam = m[1].trim();
    const generic = { monospaced: "ui-monospace, monospace", dialog: "system-ui, sans-serif", sansserif: "system-ui, sans-serif", serif: "serif" }[fam.toLowerCase()];
    return { family: generic || `"${fam}", ui-monospace, monospace`, size: Number(m[3]) };
  };
}

// c(id, ...fallbackIds) returns a CSS color and records which ids the mock used.
function palette(map, helpers, used) {
  const resolve = cssResolver(map, helpers);
  return (...ids) => {
    for (const id of ids) {
      const v = resolve(id);
      if (v) { used.add(id); return v; }
    }
    used.add(ids[0]);
    return "#ff00ff";
  };
}

function listing(c) {
  const t = (id, s) => `<span style="color:${c(id)}">${esc(s)}</span>`;
  const row = (addr, bytes, mnem, ops, extra = "", bg = "") =>
    `<div class="ln"${bg ? ` style="background:${bg}"` : ""}>${t("color.fg.listing.address", addr)}  ${t("color.fg.listing.bytes", bytes.padEnd(16))} ${mnem} ${ops}${extra}</div>`;
  const reg = s => t("color.fg.listing.register", s);
  const k = s => t("color.fg.listing.constant", s);
  const m = s => t("color.fg.listing.mnemonic", s.padEnd(10));
  const cur = c("color.bg.currentline.listing", "color.bg.currentline");
  const sel = c("color.bg.selection.listing", "color.bg.selection");
  const plate = t("color.fg.listing.comment.plate", "*".repeat(46));
  return `
<div class="ln">                     ${plate}</div>
<div class="ln">                     ${t("color.fg.listing.comment.plate", "*" + "check_license: verified by analyst".padStart(40).padEnd(44) + "*")}</div>
<div class="ln">                     ${plate}</div>
<div class="ln">                     ${t("color.fg.listing.function.return.type", "undefined4")} ${t("color.fg.listing.function.name", "check_license")}(${t("color.fg.listing.function.param.custom", "char * key")})</div>
<div class="ln">       ${t("color.fg.listing.function.variable", "int         Stack[-0x8]:4   local_8")}</div>
<div class="ln">                     ${t("color.fg.listing.label.primary", "check_license".padEnd(28))}${t("color.fg.listing.xref", "XREF[2]:  main:00401a3c(c)")}</div>
${row("00401200", "55", m("PUSH"), reg("EBP"))}
${row("00401201", "8b ec", m("MOV"), `${reg("EBP")},${reg("ESP")}`)}
${row("00401203", "83 ec 10", m("SUB"), `${reg("ESP")},${k("0x10")}`, "", cur)}
${row("00401206", "8b 45 08", m("MOV"), `${reg("EAX")},dword ptr [${reg("EBP")} + ${t("color.fg.listing.function.variable", "key")}]`)}
${row("0040120b", "74 1f", m("JZ"), t("color.fg.listing.label.local", "LAB_0040122c"))}
${row("0040120e", "e8 ed 00 00 00", m("CALL"), t("color.fg.listing.function.name", "validate_key"), "   " + t("color.fg.listing.comment.eol", "; analyst: rejects empty keys"), sel)}
${row("00401213", "83 c4 04", m("ADD"), `${reg("ESP")},${k("0x4")}`, "", sel)}
${row("00401216", "85 c0", m("TEST"), `${reg("EAX")},${reg("EAX")}`, "   " + t("color.fg.listing.comment.auto", "= 0x0 (auto)"))}
${row("00401218", "0f 0b", t("color.fg.listing.mnemonic.unimplemented", "UD2".padEnd(10)), "")}
${row("0040121a", "a3 90 60 40 00", t("color.fg.listing.mnemonic.override", "MOV".padEnd(10)), `[${t("color.fg.listing.label.non.primary", "g_licensed")}],${reg("EAX")}`, "   " + t("color.fg.listing.xref.write", "(W)"))}
<div class="ln">                     ${t("color.fg.listing.label.local", "LAB_0040122c".padEnd(28))}${t("color.fg.listing.xref", "XREF[1]:  0040120b(j)")}</div>
${row("0040122c", "33 c0", m("XOR"), `${reg("EAX")},${reg("EAX")}`)}
${row("00401231", "c3", m("RET"), "")}`;
}

function flowArrows(c) {
  const a = c("color.fg.listing.flow.arrow.active"), i = c("color.fg.listing.flow.arrow.inactive"), s = c("color.fg.listing.flow.arrow.selected");
  return `<svg class="arrows" viewBox="0 0 24 340" preserveAspectRatio="none" aria-hidden="true">
  <path d="M22 177 H8 V325 H22" fill="none" stroke="${a}" stroke-width="2"/><path d="M17 321 l5 4 -5 4" fill="none" stroke="${a}" stroke-width="2"/>
  <path d="M22 117 H14 V197 H22" fill="none" stroke="${i}" stroke-width="1.5"/>
  <path d="M22 237 H4 V300 H22" fill="none" stroke="${s}" stroke-width="2"/></svg>`;
}

function decompiler(c) {
  const t = (id, s) => `<span style="color:${c(id)}">${esc(s)}</span>`;
  const kw = s => t("color.fg.decompiler.keyword", s), ty = s => t("color.fg.decompiler.type", s);
  const v = s => `<span style="color:${c("color.fg.decompiler.variable")};background:${c("color.bg.decompiler.current.variable")}">${esc(s)}</span>`;
  const p = s => t("color.fg.decompiler.parameter", s), k = s => t("color.fg.decompiler.constant", s);
  return `<div class="ln">${t("color.fg.decompiler.comment", "/* Validates a license key */")}</div>
<div class="ln">${ty("undefined4")} ${t("color.fg.decompiler", "check_license")}(${ty("char")} *${p("key")})</div>
<div class="ln">{</div>
<div class="ln">  ${ty("int")} ${v("iVar1")};</div>
<div class="ln"> </div>
<div class="ln">  ${kw("if")} (${p("key")} == (${ty("char")} *)${k("0x0")}) {</div>
<div class="ln">    ${kw("return")} ${k("0")};</div>
<div class="ln">  }</div>
<div class="ln">  ${v("iVar1")} = ${t("color.fg.decompiler.external.function", "validate_key")}(${p("key")});</div>
<div class="ln">  ${kw("if")} (${v("iVar1")} != ${k("0")}) {</div>
<div class="ln">    ${t("color.fg.decompiler.global", "g_licensed")} = ${k("1")};</div>
<div class="ln">  }</div>
<div class="ln">  ${t("color.fg.decompiler.error", "halt_baddata();")}  ${t("color.fg.decompiler.special", "/* WARNING: bad instruction */")}</div>
<div class="ln">  ${kw("return")} ${v("iVar1")};</div>
<div class="ln">}</div>`;
}

function graph(c, mono) {
  const bg = c("color.bg.plugin.functiongraph"), body = c("color.bg.listing"), fg = c("color.fg.listing.mnemonic");
  const entry = c("color.bg.plugin.functiongraph.vertex.entry"), exit = c("color.bg.plugin.functiongraph.vertex.exit");
  const cond = c("color.bg.plugin.functiongraph.edge.jump.conditional"), unc = c("color.bg.plugin.functiongraph.edge.jump.unconditional");
  const fall = c("color.bg.plugin.functiongraph.edge.fall.through"), hl = c("color.bg.plugin.functiongraph.edge.jump.conditional.highlight");
  const label = c("color.fg.plugin.functiongraph.label.non.picked");
  const box = (x, y, w, title, head, lines) => `<g><rect x="${x}" y="${y}" width="${w}" height="${18 + lines.length * 14}" fill="${body}" stroke="${label}" stroke-width="0.6"/>
<rect x="${x}" y="${y}" width="${w}" height="16" fill="${head}"/><text x="${x + 6}" y="${y + 12}" fill="${label}" font-size="10">${esc(title)}</text>
${lines.map((l, i) => `<text x="${x + 6}" y="${y + 30 + i * 14}" fill="${fg}" font-size="10">${esc(l)}</text>`).join("")}</g>`;
  return `<svg viewBox="0 0 360 250" class="graph" role="img" aria-label="Function graph mock" style="background:${bg};font-family:${mono}">
<defs>${[["c", cond], ["u", unc], ["f", fall], ["h", hl]].map(([k, col]) => `<marker id="m${k}${col.replace(/\W/g, "")}" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L8 4 L0 8z" fill="${col}"/></marker>`).join("")}</defs>
<path d="M120 76 C120 110 70 110 70 140" fill="none" stroke="${cond}" stroke-width="2" marker-end="url(#mc${cond.replace(/\W/g, "")})"/>
<path d="M160 76 C160 110 250 110 250 140" fill="none" stroke="${fall}" stroke-width="2" marker-end="url(#mf${fall.replace(/\W/g, "")})"/>
<path d="M70 196 C70 215 170 205 170 214" fill="none" stroke="${unc}" stroke-width="2" marker-end="url(#mu${unc.replace(/\W/g, "")})"/>
<path d="M250 196 C250 215 190 205 190 214" fill="none" stroke="${hl}" stroke-width="2.5" marker-end="url(#mh${hl.replace(/\W/g, "")})"/>
${box(80, 14, 140, "00401200 entry", entry, ["PUSH EBP", "MOV  EBP,ESP", "JZ   LAB_0040122c"])}
${box(10, 140, 120, "0040120e", body, ["CALL validate_key", "TEST EAX,EAX"])}
${box(195, 140, 120, "0040122c", body, ["XOR  EAX,EAX", "JMP  exit"])}
${box(140, 214, 90, "00401231 exit", exit, [])}
</svg>`;
}

function terminal(c) {
  const names = ["black", "red", "green", "yellow", "blue", "magenta", "cyan", "white"];
  const rows = ["normal", "bright", "dim"].map(kind =>
    `<div class="ln">${esc(kind.padEnd(7))}${names.map(n => `<span style="color:${c(`color.fg.plugin.terminal.${kind}.${n}`)}">${esc(n.padEnd(8))}</span>`).join("")}</div>`).join("");
  return `<div class="ln" style="color:${c("color.fg.plugin.terminal")}">$ gdb ./crackme   (terminal foreground)</div>${rows}`;
}

function help(c) {
  const th = c("color.fg.help.selector.th");
  return `<div style="color:${c("color.fg.help.selector.h1")};font:italic 700 22px serif;text-align:center">Function Graph</div>
<div style="color:${c("color.fg.help.selector.h2")};font:700 15px serif;margin:8px 0 2px">Vertex Actions</div>
<div style="color:${c("color.fg.help.selector.h3")};font:700 13px serif;margin:4px 0">Grouping</div>
<p style="margin:4px 0">Select vertices, then press <code style="color:${c("color.fg.help.selector.code")}">Ctrl-G</code>. Saved to <code style="color:${c("color.fg.help.selector.code.path")}">~/.ghidra/prefs</code>.</p>
<table class="ht"><tr><th style="background:${th};color:gray">Key</th><th style="background:${th};color:gray">Action</th></tr><tr><td>G</td><td>Group</td></tr></table>
<p style="color:${c("color.fg.help.selector.p.related.topic")};margin:6px 0 0">Related topic: Listing View</p>
<p style="color:${c("color.fg.help.selector.p.provided.by.plugin")};margin:2px 0 0">Provided by: FunctionGraphPlugin</p>`;
}

function chrome(c) {
  const rows = ["main", "check_license", "validate_key", "FUN_00401300"].map((n, i) =>
    `<tr style="background:${c(i % 2 ? "color.bg.table.row.alt" : "color.bg.table.row")}"><td>${esc(n)}</td><td style="color:${c("color.fg.table.uneditable.unselected")}">0040${1200 + i * 64}</td></tr>`).join("");
  return `<div class="dock" style="background:${c("color.bg.header.active")};color:${c("color.fg.header.active")}">Listing: crackme.exe (focused)</div>
<div class="dock" style="background:${c("color.bg.header.inactive")};color:${c("color.fg.header.inactive")}">Symbol Tree</div>
<div style="background:${c("color.bg.tree")};padding:4px 8px">
  <div>▾ Functions</div><div style="background:${c("color.bg.tree.selected")};color:${c("color.fg.tree.selected")};padding-left:14px">check_license</div><div style="padding-left:14px">validate_key</div>
  <div style="color:${c("color.fg.disabled")};padding-left:14px">(disabled item)</div><div style="color:${c("color.fg.error")};padding-left:14px">error: bad reference</div></div>
<table class="tbl" style="border-color:${c("color.bg.table.grid")}">${rows}</table>`;
}

// system.color.* ids are filled by the LaF at runtime (generic/theme/laf/*UiDefaultsMapper.java), not by theme files.
// Flat Dark bg.view and fg.view are pinned in FlatDarkUiDefaultsMapper; the rest approximate FlatLaf defaults.
const SYSTEM_COLORS = {
  dark: {
    "system.color.bg.view": ["#1c1d1e", "FlatDarkUiDefaultsMapper"],
    "system.color.fg.view": ["lightgray", "FlatDarkUiDefaultsMapper"],
    "system.color.bg.control": ["#3c3f41", "approx. FlatLaf Button.background"],
    "system.color.fg.control": ["#bbbbbb", "approx. FlatLaf Button.foreground"],
    "system.color.bg.selected.view": ["#4b6eaf", "approx. FlatLaf TextArea.selectionBackground"],
    "system.color.fg.selected.view": ["#ffffff", "approx. FlatLaf TextArea.selectionForeground"],
    "system.color.fg.disabled": ["#8c8c8c", "approx. FlatLaf Label.disabledForeground"],
  },
  light: {
    "system.color.bg.view": ["#ffffff", "approx. LaF TextArea.background"],
    "system.color.fg.view": ["#000000", "approx. LaF TextArea.foreground"],
    "system.color.bg.control": ["#f2f2f2", "approx. LaF Button.background"],
    "system.color.fg.control": ["#000000", "approx. LaF Button.foreground"],
    "system.color.bg.selected.view": ["#2675bf", "approx. LaF TextArea.selectionBackground"],
    "system.color.fg.selected.view": ["#ffffff", "approx. LaF TextArea.selectionForeground"],
    "system.color.fg.disabled": ["#8c8c8c", "approx. LaF Label.disabledForeground"],
  },
};

const SURFACES = [
  ["Listing (CodeBrowser)", (c, f) => `<div class="code" style="background:${c("color.bg.listing")};color:${c("color.fg.listing.mnemonic", "color.fg")};font-family:${f.mono}">${flowArrows(c)}${listing(c)}</div>`],
  ["Decompiler", (c, f) => `<div class="code" style="background:${c("color.bg.decompiler")};color:${c("color.fg.decompiler")};font-family:${f.mono}">${decompiler(c)}</div>`],
  ["Function Graph", (c, f) => graph(c, f.mono)],
  ["Docking headers, tree, table", (c, f) => `<div class="ui" style="background:${c("color.bg")};color:${c("color.fg")};font-family:${f.ui}">${chrome(c)}</div>`],
  ["Terminal", (c, f) => `<div class="code" style="background:${c("color.bg.plugin.terminal")};font-family:${f.mono}">${terminal(c)}</div>`],
  ["Help page (JavaHelp)", c => `<div class="ui" style="background:${c("color.bg")};color:${c("color.fg")};font-family:serif">${help(c)}</div>`],
];

export function renderPreview({ header, dark, base, effective, theme, failAA, failAAA, errors, warnings, helpers }) {
  const assumed = [];
  for (const [id, [value, why]] of Object.entries(SYSTEM_COLORS[dark ? "dark" : "light"])) {
    if (!base.has(id)) { base = new Map(base).set(id, value); assumed.push([id, value, why]); }
    if (!effective.has(id)) effective = new Map(effective).set(id, value);
  }
  const usedBase = new Set(), usedTheme = new Set();
  const cBase = palette(base, helpers, usedBase), cTheme = palette(effective, helpers, usedTheme);
  const fonts = map => {
    const f = fontResolver(map, helpers);
    const mono = f("font.listing.base") || f("font.monospaced") || { family: "ui-monospace, monospace" };
    const ui = f("font.standard") || { family: "system-ui, sans-serif" };
    return { mono: mono.family, ui: ui.family };
  };
  const fBase = fonts(base), fTheme = fonts(effective);
  const panes = SURFACES.map(([title, render]) => `<section><h2>${esc(title)}</h2><div class="pair">
<figure><figcaption>Stock</figcaption>${render(cBase, fBase)}</figure>
<figure><figcaption>${esc(header.name ?? "Theme")}</figcaption>${render(cTheme, fTheme)}</figure></div></section>`).join("\n");

  const canvas = helpers.parseColor(cssResolver(effective, helpers)("color.bg.listing") || "") || [0, 0, 0];
  const swatches = [...theme].filter(([, { value, type }]) => type === "color" && helpers.parseColor(value)).map(([id, { value }]) => {
    const rgb = helpers.parseColor(value);
    const r = helpers.ratio(rgb, canvas);
    return `<div class="sw"><span class="chip" style="background:${esc(value)}"></span><code title="${esc(id)}">${esc(id.replace(/^color\.(palette\.[^.]+\.)?/, ""))}</code><span>${esc(value.toUpperCase())}</span><span class="r">${r.toFixed(2)}:1</span></div>`;
  }).join("");

  const inherited = [...usedTheme].filter(id => !theme.has(id) && cssResolver(base, helpers)(id) === cssResolver(effective, helpers)(id)).sort();

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(header.name ?? "GTheme")} Preview</title>
<style>
:root{--page:#f4f4f2;--ink:#1d1d1b;--muted:#5f5f5a;--line:#d8d8d2;--card:#ffffff}
@media (prefers-color-scheme:dark){:root{--page:#161615;--ink:#ecebe6;--muted:#a3a29b;--line:#34332f;--card:#1f1e1c}}
*{box-sizing:border-box}body{margin:0;background:var(--page);color:var(--ink);font:14px/1.45 system-ui,sans-serif}
main{max-width:1500px;margin:0 auto;padding:24px 16px 64px}h1{font-size:22px;margin:0 0 4px}h2{font-size:15px;margin:28px 0 8px}
.meta{color:var(--muted);margin:0 0 16px}.pair{display:grid;grid-template-columns:1fr 1fr;gap:12px}
@media (max-width:900px){.pair{grid-template-columns:1fr}}
figure{margin:0;min-width:0}figcaption{font-size:12px;color:var(--muted);margin-bottom:4px}
.code{position:relative;overflow-x:auto;padding:10px 10px 10px 30px;font-size:12px;line-height:20px;border-radius:4px;white-space:normal}
.code .ln{white-space:pre}.arrows{position:absolute;left:4px;top:10px;width:24px;height:340px}
.ui{padding:0 0 8px;border-radius:4px;font-size:13px;overflow:hidden}.dock{padding:5px 8px;font-weight:600;font-size:12px}
.tbl{border-collapse:collapse;margin:8px;width:calc(100% - 16px)}.tbl td{border:1px solid;border-color:inherit;padding:3px 8px}
.ht{border-collapse:collapse;margin-top:6px}.ht td,.ht th{border:1px solid #777;padding:2px 10px}
.ui p{padding:0 10px}.ui>div{padding-left:0}
.graph{width:100%;max-height:340px;border-radius:4px;display:block}
.sws{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:6px}
.sw{display:grid;grid-template-columns:28px 1fr auto auto;gap:8px;align-items:center;background:var(--card);border:1px solid var(--line);border-radius:4px;padding:5px 8px;font-size:12px}
.chip{width:28px;height:20px;border-radius:3px;border:1px solid var(--line)}.sw code{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.r{color:var(--muted)}
.box{background:var(--card);border:1px solid var(--line);border-radius:4px;padding:10px 12px;font-size:13px}
.box code{font-size:12px}
</style></head><body><main>
<h1>${esc(header.name ?? "GTheme")} Preview</h1>
<p class="meta">lookAndFeel ${esc(header.lookAndFeel ?? "?")} · useDarkDefaults ${dark} · ${theme.size} ids set · lint: ${errors.length} errors, ${warnings.length} warnings, ${failAA.length} pairs below AA, ${failAAA.length} AA-not-AAA.
Every color below is resolved from its real theme id. Stock is the repo's own defaults for the same look and feel. Magenta means an id did not resolve. Browser fonts approximate Java fonts.</p>
<h2>Literal colors in this theme (contrast on the listing canvas)</h2>
<div class="sws">${swatches}</div>
${panes}
<h2>Runtime LaF colors assumed for this preview</h2>
<div class="box">${assumed.map(([id, v, why]) => `<code>${esc(id)}</code> = ${esc(v)} <span class="r">(${esc(why)})</span>`).join("<br>")}</div>
<h2>Ids shown above that this theme leaves at stock</h2>
<div class="box">${inherited.length ? inherited.map(id => `<code>${esc(id)}</code>`).join(" · ") : "None. Every id in the mock is set by the theme."}</div>
</main></body></html>`;
}
