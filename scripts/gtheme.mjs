#!/usr/bin/env node
// gtheme.mjs - Key catalog and theme-file lint for Ghidra-style GTheme repos (*.theme.properties).
// Usage: node scripts/gtheme.mjs catalog <repo-dir>
//        node scripts/gtheme.mjs lint <repo-dir> <file.theme>
//        node scripts/gtheme.mjs preview <repo-dir> <file.theme> <out.html>
// Parsing mirrors Ghidra's AbstractThemeReader and ThemeReader: '#' line comments, '//' trailing comments,
// a header of name / lookAndFeel / useDarkDefaults, and no [sections] inside a theme file.
import fs from "node:fs";
import path from "node:path";

const SKIP_DIRS = new Set(["node_modules", ".git", "build", "bin", "dist", "out", ".gradle", "target"]);
const FALLBACK_LAFS = ["Metal", "Nimbus", "GTK+", "CDE/Motif", "Flat Light", "Flat Dark", "Windows", "Windows Classic", "Mac OS X"];
const DARK_LAFS = new Set(["Flat Dark"]);
const TYPE_PREFIXES = [
  ["color", ["color.", "[color]", "[laf.color]"]],
  ["font", ["font.", "[font]", "[laf.font]"]],
  ["icon", ["icon.", "[icon]", "[laf.icon]"]],
  ["boolean", ["[laf.boolean]"]],
  ["string", ["[laf.string]"]],
];
const MAX_REPORT = 200;

const [cmd, repoArg, themeArg, outArg] = process.argv.slice(2);
if (!["catalog", "lint", "preview"].includes(cmd) || !repoArg || (cmd !== "catalog" && !themeArg) || (cmd === "preview" && !outArg)) {
  console.error("Usage: node gtheme.mjs catalog <repo-dir> | lint <repo-dir> <file.theme> | preview <repo-dir> <file.theme> <out.html>");
  process.exit(1);
}
const repo = path.resolve(repoArg);

function walk(dir, out) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    if (e.isDirectory()) {
      if (!SKIP_DIRS.has(e.name)) walk(path.join(dir, e.name), out);
    } else if (e.isFile()) {
      out.push(path.join(dir, e.name));
    }
  }
  return out;
}

function readLines(text) {
  const lines = [];
  text.split(/\r?\n/).forEach((raw, i) => {
    let line = raw;
    const c = line.indexOf("//");
    if (c >= 0) line = line.slice(0, c);
    line = line.trim();
    if (!line || line.startsWith("#")) return;
    lines.push({ line, n: i + 1 });
  });
  return lines;
}

const isSection = l => l.startsWith("[") && l.endsWith("]");
const typeOf = key => (TYPE_PREFIXES.find(([, ps]) => ps.some(p => key.startsWith(p))) || [null])[0];

function normId(key) {
  if (key.startsWith("[laf.")) return "laf." + key.slice(5).replace("]", ".");
  return key.replace(/^\[(color|font|icon)\]/, "");
}

// Ghidra font refs may carry a modifier suffix such as font.listing.base[italic].
const refId = value => normId(value).replace(/\[[^\]]*\]$/, "");

function splitKV(line) {
  const eq = line.indexOf("=");
  if (eq < 0) return null;
  return { key: line.slice(0, eq).trim(), value: line.slice(eq + 1).trim() };
}

function loadDefaults() {
  const files = walk(repo, []).filter(f => f.endsWith(".theme.properties")).sort();
  const layers = { Defaults: new Map(), "Dark Defaults": new Map() };
  const origin = new Map();
  const refs = new Set();
  for (const file of files) {
    const rel = path.relative(repo, file);
    let section = "";
    for (const { line } of readLines(fs.readFileSync(file, "utf8"))) {
      if (isSection(line)) { section = line.slice(1, -1); continue; }
      const kv = splitKV(line);
      if (!kv) continue;
      const id = normId(kv.key);
      (layers[section] ||= new Map()).set(id, kv.value);
      if (!origin.has(id)) origin.set(id, rel);
      if (typeOf(kv.value)) refs.add(refId(kv.value));
    }
  }
  return { files, layers, origin, refs };
}

function lafNames() {
  const f = walk(repo, []).find(p => p.endsWith(path.join("generic", "theme", "LafType.java")));
  if (!f) return { names: FALLBACK_LAFS, from: "built-in list (LafType.java not found)" };
  const names = [...fs.readFileSync(f, "utf8").matchAll(/^\s*[A-Z_]+\("([^"]+)"/gm)].map(m => m[1]);
  return names.length ? { names, from: path.relative(repo, f) } : { names: FALLBACK_LAFS, from: "built-in list" };
}

function parseColor(v) {
  const s = v.trim().toLowerCase();
  let m = s.match(/^(?:#|0x)([0-9a-f]{6})([0-9a-f]{2})?$/);
  if (m) return [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16));
  m = s.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  if (m) return [m[1], m[2], m[3]].map(Number);
  return null;
}

function parseFont(v) {
  const s = v.trim().replace(/^\(/, "").replace(/\)$/, "");
  const size = s.lastIndexOf("-");
  const style = s.lastIndexOf("-", size - 1);
  if (size <= 0 || style <= 0) return false;
  return /^\d+$/.test(s.slice(size + 1)) && /^(plain|bold|italic|bolditalic)$/i.test(s.slice(style + 1, size));
}

function luminance([r, g, b]) {
  const c = [r, g, b].map(x => { x /= 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const ratio = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

function resolver(map) {
  return function resolve(id, seen = new Set()) {
    if (seen.has(id) || !map.has(id)) return null;
    seen.add(id);
    const v = map.get(id);
    return typeOf(v) ? resolve(refId(v), seen) : parseColor(v);
  };
}

function pairBg(fgId, map) {
  const parts = fgId.split(".").slice(2);
  for (let i = parts.length; i >= 0; i--) {
    const bg = ["color", "bg", ...parts.slice(0, i)].join(".");
    if (map.has(bg)) return bg;
  }
  return null;
}

const defs = loadDefaults();
const lafs = lafNames();

if (cmd === "catalog") {
  if (!defs.files.length) {
    console.log("No *.theme.properties files found.");
    process.exit(0);
  }
  console.log(`GTheme files: ${defs.files.length}. Valid lookAndFeel values (${lafs.from}): ${lafs.names.join(", ")}`);
  console.log("A theme file may only set ids listed here; any other id parses but nothing reads it.");
  console.log("Format per line: id = default [| dark: value] [| <LaF>: value]");
  const extra = Object.keys(defs.layers).filter(s => s !== "Defaults" && s !== "Dark Defaults" && s !== "");
  const byFile = new Map();
  for (const [id, file] of defs.origin) (byFile.get(file) || byFile.set(file, []).get(file)).push(id);
  for (const [file, ids] of [...byFile].sort()) {
    console.log(`\n# ${file}`);
    for (const id of ids.sort()) {
      const parts = [`${id} = ${defs.layers.Defaults.get(id) ?? "(none)"}`];
      if (defs.layers["Dark Defaults"].has(id)) parts.push(`dark: ${defs.layers["Dark Defaults"].get(id)}`);
      for (const s of extra) if (defs.layers[s].has(id)) parts.push(`${s}: ${defs.layers[s].get(id)}`);
      console.log(parts.join(" | "));
    }
  }
  process.exit(0);
}

const errors = [];
const warnings = [];
const info = [];
const text = fs.readFileSync(path.resolve(themeArg), "utf8");
const header = {};
const theme = new Map();
const themeRefs = new Set();
let inSection = false;
for (const { line, n } of readLines(text)) {
  if (isSection(line)) {
    errors.push(`line ${n}: section ${line} is not allowed in a theme file; Ghidra rejects it.`);
    inSection = true;
    continue;
  }
  const kv = splitKV(line);
  if (!kv) { errors.push(`line ${n}: not a key = value line: ${line}`); continue; }
  if (inSection) continue;
  if (["name", "lookAndFeel", "useDarkDefaults"].includes(kv.key)) { header[kv.key] = kv.value; continue; }
  const type = typeOf(kv.key);
  if (!type) { errors.push(`line ${n}: Ghidra cannot process "${kv.key}" (valid prefixes: color. font. icon. [laf.color] [laf.font] [laf.icon] [laf.boolean] [laf.string]).`); continue; }
  if (/\s/.test(kv.key)) { errors.push(`line ${n}: whitespace inside id "${kv.key}".`); continue; }
  const id = normId(kv.key);
  if (theme.has(id)) errors.push(`line ${n}: duplicate id ${id}.`);
  theme.set(id, { value: kv.value, n, type });
  if (typeOf(kv.value)) themeRefs.add(refId(kv.value));
}

if (!header.name) errors.push("header: missing name.");
if (!lafs.names.includes(header.lookAndFeel)) {
  errors.push(`header: lookAndFeel "${header.lookAndFeel ?? ""}" is not one of ${lafs.names.map(s => `"${s}"`).join(", ")}. Ghidra refuses to load the theme.`);
}
if (header.useDarkDefaults !== undefined && !/^(true|false)$/.test(header.useDarkDefaults)) {
  warnings.push(`header: useDarkDefaults "${header.useDarkDefaults}" is read as false.`);
}
const dark = header.useDarkDefaults === "true";
if (DARK_LAFS.has(header.lookAndFeel) && !dark) warnings.push(`header: ${header.lookAndFeel} normally pairs with useDarkDefaults = true.`);

const known = id => defs.layers.Defaults.has(id) || defs.layers["Dark Defaults"].has(id) ||
  Object.values(defs.layers).some(m => m.has(id));
let inert = 0;
let lafUnverified = 0;
for (const [id, { value, n, type }] of theme) {
  if (id.startsWith("laf.") && !known(id)) lafUnverified++;
  else if (id.startsWith("laf.")) { /* set by a repo theme file, so the LaF reads it */ }
  else if (!known(id) && !themeRefs.has(id) && !defs.refs.has(id)) {
    inert++;
    if (inert <= MAX_REPORT) warnings.push(`line ${n}: ${id} is not defined in any *.theme.properties and nothing references it; it has no effect.`);
  }
  if (typeOf(value)) {
    const ref = refId(value);
    if (!theme.has(ref) && !known(ref) && !ref.startsWith("laf.") && !ref.startsWith("system.")) {
      errors.push(`line ${n}: ${id} refers to ${ref}, which is defined nowhere.`);
    }
  } else if (type === "color" && !parseColor(value)) {
    info.push(`line ${n}: ${id} = ${value} is not hex or rgb(); Ghidra accepts it only if it is a web color name.`);
  } else if (type === "font" && !parseFont(value)) {
    errors.push(`line ${n}: ${id} = ${value} is not Family-STYLE-size (e.g. JetBrains Mono-PLAIN-13).`);
  } else if (type === "boolean" && !/^(true|false)$/i.test(value)) {
    warnings.push(`line ${n}: ${id} = ${value} is read as false.`);
  }
}
if (lafUnverified) info.push(`${lafUnverified} [laf.*] ids are Swing/FlatLaf UIManager keys; the repo cannot confirm the LaF reads them. Check them in the running app.`);

const lafLayer = defs.layers[header.lookAndFeel] || new Map();
const base = new Map([...defs.layers.Defaults, ...(dark ? defs.layers["Dark Defaults"] : []), ...lafLayer]);
const effective = new Map(base);
for (const [id, { value }] of theme) effective.set(id, value);
const before = resolver(base);
const after = resolver(effective);
const failAA = [];
const failAAA = [];
let checked = 0;
for (const id of [...base.keys()].filter(k => k.startsWith("color.fg")).sort()) {
  const bg = pairBg(id, base);
  if (!bg) continue;
  const f1 = after(id), b1 = after(bg);
  if (!f1 || !b1) continue;
  const f0 = before(id), b0 = before(bg);
  if (String(f0) === String(f1) && String(b0) === String(b1)) continue;
  checked++;
  const r = ratio(f1, b1);
  const tags = [theme.has(id) ? "" : "inherited default", bg === "color.bg" ? "generic bg, may be a false alarm" : ""].filter(Boolean);
  const row = `${r.toFixed(2)}:1  ${id} on ${bg}${tags.length ? `  (${tags.join("; ")})` : ""}`;
  if (r < 4.5) failAA.push(row);
  else if (r < 7) failAAA.push(row);
}

if (cmd === "preview") {
  const { renderPreview } = await import("./gtheme-preview.mjs");
  const html = renderPreview({
    header, dark, base, effective, theme, failAA, failAAA, errors, warnings,
    helpers: { typeOf, refId, parseColor, ratio },
  });
  fs.writeFileSync(path.resolve(outArg), html);
  console.log(`Preview: ${path.resolve(outArg)} (lint errors ${errors.length}, warnings ${warnings.length}, below AA ${failAA.length})`);
  process.exit(errors.length ? 1 : 0);
}

const show = (title, rows) => {
  console.log(`\n${title}: ${rows.length}`);
  rows.slice(0, MAX_REPORT).forEach(r => console.log(`  ${r}`));
  if (rows.length > MAX_REPORT) console.log(`  ... ${rows.length - MAX_REPORT} more`);
};
console.log(`Theme: ${header.name ?? "(no name)"} | lookAndFeel: ${header.lookAndFeel ?? "(none)"} | useDarkDefaults: ${dark}`);
console.log(`Ids set: ${theme.size}. Repo theme files: ${defs.files.length}.`);
show("ERRORS", errors);
show("WARNINGS", warnings);
show("NOTES", info);
console.log(`\nContrast: ${checked} fg/bg pairs changed by this theme. Each fg id is paired with the nearest color.bg id sharing its path, so check flagged pairs in the app.`);
show("Below 4.5:1 (fails WCAG AA)", failAA);
show("4.5 to 7:1 (AA, not AAA)", failAAA);
process.exit(errors.length ? 1 : 0);
