#!/usr/bin/env node
// sourcemap-probe.mjs - Checks each script URL for a reachable source map with embedded sources.
// Usage: node scripts/sourcemap-probe.mjs <script-urls.txt> [--recover <out-dir>]
// Prints one tab-separated row per script. With --recover, writes every embedded source under
// <out-dir> and records where each file came from in <out-dir>/PROVENANCE.tsv.
import fs from "node:fs";
import path from "node:path";

const MAX_SCRIPTS = 40;
const FETCH_TIMEOUT_MS = 15000;

const [listFile, flag, outArg] = process.argv.slice(2);
if (!listFile) {
  console.error("Usage: node sourcemap-probe.mjs <script-urls.txt> [--recover <out-dir>]");
  process.exit(1);
}
const recoverDir = flag === "--recover" && outArg ? path.resolve(outArg) : null;

const urls = [...new Set(fs.readFileSync(listFile, "utf8").split("\n").map(s => s.trim()).filter(Boolean))]
  .slice(0, MAX_SCRIPTS);

async function get(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), headers: { "User-Agent": "Mozilla/5.0" } });
  return { ok: res.ok, status: res.status, headers: res.headers, text: res.ok ? await res.text() : "" };
}

function findMapRef(js, headers) {
  const header = headers.get("sourcemap") || headers.get("x-sourcemap");
  if (header) return header;
  const at = js.lastIndexOf("sourceMappingURL=");
  if (at < 0 || !/[#@]\s*$/.test(js.slice(Math.max(0, at - 8), at))) return null;
  const match = js.slice(at + "sourceMappingURL=".length).match(/^[^\s'"*]+/);
  return match ? match[0] : null;
}

function decodeDataUrl(ref) {
  const comma = ref.indexOf(",");
  const meta = ref.slice(5, comma);
  const body = ref.slice(comma + 1);
  return meta.endsWith(";base64") ? Buffer.from(body, "base64").toString("utf8") : decodeURIComponent(body);
}

function parseMap(text) {
  return JSON.parse(text.replace(/^\)\]\}'[^\n]*\n/, ""));
}

// Strips bundler schemes and parent hops, then refuses any path that would land outside the out dir.
function safeTarget(source, root) {
  let rel = source
    .replace(/^[a-z][a-z0-9+.-]*:\/\/+/i, "")
    .replace(/\?.*$/, "")
    .split("/")
    .filter(seg => seg && seg !== "." && seg !== ".." && seg !== "~")
    .join("/");
  if (!rel) return null;
  const target = path.resolve(root, rel);
  return target.startsWith(root + path.sep) ? target : null;
}

const rows = [];
const provenance = [];

for (const scriptUrl of urls) {
  let row = { status: "error", script: scriptUrl, map: "-", sources: 0, embedded: 0, note: "" };
  try {
    const js = await get(scriptUrl);
    if (!js.ok) {
      row.note = `script HTTP ${js.status}`;
      rows.push(row);
      continue;
    }
    const ref = findMapRef(js.text, js.headers);
    if (!ref) {
      row.status = "no-map";
      rows.push(row);
      continue;
    }
    let mapText;
    if (ref.startsWith("data:")) {
      row.map = "inline data: URL";
      mapText = decodeDataUrl(ref);
    } else {
      const mapUrl = new URL(ref, scriptUrl).href;
      row.map = mapUrl;
      const m = await get(mapUrl);
      if (!m.ok) {
        row.status = "map-unreachable";
        row.note = `map HTTP ${m.status}`;
        rows.push(row);
        continue;
      }
      mapText = m.text;
    }
    const map = parseMap(mapText);
    const sources = Array.isArray(map.sources) ? map.sources : [];
    const contents = Array.isArray(map.sourcesContent) ? map.sourcesContent : [];
    row.sources = sources.length;
    row.embedded = contents.filter(c => typeof c === "string").length;
    row.status = row.embedded > 0 ? "recoverable" : "names-only";

    if (recoverDir && row.embedded > 0) {
      const root = map.sourceRoot || "";
      sources.forEach((src, i) => {
        const body = contents[i];
        if (typeof body !== "string") return;
        const full = root && !/^[a-z][a-z0-9+.-]*:/i.test(src) ? `${root.replace(/\/$/, "")}/${src}` : src;
        if (/(^|\/)node_modules\//.test(full)) return;
        const target = safeTarget(full, recoverDir);
        if (!target) return;
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, body);
        provenance.push(`${path.relative(recoverDir, target)}\t${row.map}\t${scriptUrl}`);
      });
    }
  } catch (err) {
    row.note = String(err && err.message ? err.message : err).slice(0, 120);
  }
  rows.push(row);
}

console.log("status\tembedded/sources\tscript\tmap\tnote");
for (const r of rows) {
  console.log(`${r.status}\t${r.embedded}/${r.sources}\t${r.script}\t${r.map}\t${r.note}`);
}

const recoverable = rows.filter(r => r.status === "recoverable").length;
console.log("");
console.log(`Scripts probed: ${rows.length}${urls.length === MAX_SCRIPTS ? ` (capped at ${MAX_SCRIPTS})` : ""}. Maps with embedded sources: ${recoverable}.`);

if (recoverDir) {
  fs.mkdirSync(recoverDir, { recursive: true });
  fs.writeFileSync(path.join(recoverDir, "PROVENANCE.tsv"), ["path\tmap\tscript", ...provenance].join("\n") + "\n");
  console.log(`Recovered ${provenance.length} files (node_modules skipped) to ${recoverDir}. Provenance: PROVENANCE.tsv.`);
}
