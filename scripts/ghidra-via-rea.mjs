#!/usr/bin/env node
// ghidra-via-rea.mjs — native evidence through the REA CLI.
// Writes <workspace>/<job>/ghidra-evidence.json. Default workspace is ./workspace
// under the skill root (gitignored). Exits non-zero when the ghidra provider
// is missing. Does not launch Ghidra, a JDK, or a Node native binding.
// Usage:
//   node scripts/ghidra-via-rea.mjs <binary> --job <job> [--workspace <dir>] [--rea <bin>] [--from-json <file>]

import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const skillRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const JOB_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const OVERVIEW_KEYS = ["image_base", "segment_count", "procedure_count", "string_count"];
const COUNT_KEYS = ["segment_count", "procedure_count", "string_count"];
const SEGMENT_KEYS = ["name", "start", "end", "length", "image_base", "address_space"];
const DROP_KEY = /decompile|pseudocode|pcode|c_code|source_path|source_file|file_path/i;
const SEGMENT_CAP = 64;
const USAGE = "usage: node scripts/ghidra-via-rea.mjs <binary> --job <job> [--workspace <dir>] [--rea <bin>] [--from-json <file>]";

function die(message, code = 1) {
  console.error(message);
  process.exit(code);
}

function isObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function parseArgs(argv) {
  const opts = {
    binary: null,
    job: null,
    workspace: path.join(skillRoot, "workspace"),
    rea: "rea",
    fromJson: null,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--job") opts.job = argv[++i];
    else if (arg === "--workspace") opts.workspace = argv[++i];
    else if (arg === "--rea") opts.rea = argv[++i];
    else if (arg === "--from-json") opts.fromJson = argv[++i];
    else if (arg === "--help" || arg === "-h") {
      console.log(USAGE);
      process.exit(0);
    } else if (arg.startsWith("-")) die(`unknown option ${arg}\n${USAGE}`);
    else if (!opts.binary) opts.binary = arg;
    else die(USAGE);
  }
  if (!opts.binary || !opts.job || !opts.workspace || !opts.rea) die(USAGE);
  if (opts.fromJson === undefined) die(USAGE);
  return opts;
}

function real(file) {
  const abs = path.resolve(file);
  let cursor = abs;
  const missing = [];
  while (!fs.existsSync(cursor)) {
    const parent = path.dirname(cursor);
    if (parent === cursor) return abs;
    missing.push(path.basename(cursor));
    cursor = parent;
  }
  return path.join(fs.realpathSync(cursor), ...missing.reverse());
}

function inside(root, candidate) {
  const rel = path.relative(root, candidate);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

function gitTop(dir) {
  const result = spawnSync("git", ["-C", dir, "rev-parse", "--show-toplevel"], { encoding: "utf8" });
  if (result.status !== 0) return null;
  const top = result.stdout.trim();
  return top ? real(top) : null;
}

function assertOutsideTarget(binaryAbs, evidenceFile) {
  const evidenceReal = real(evidenceFile);
  const binaryDir = path.dirname(real(binaryAbs));
  const top = gitTop(binaryDir);
  if (top && inside(top, evidenceReal)) {
    die(`refusing to write evidence inside the target repo: ${evidenceReal}`);
  }
  if (inside(binaryDir, evidenceReal)) {
    die(`refusing to write evidence inside the binary directory: ${evidenceReal}`);
  }
}

function sha256(file) {
  const hash = crypto.createHash("sha256");
  const fd = fs.openSync(file, "r");
  const buf = Buffer.alloc(1024 * 1024);
  try {
    let read = 0;
    while ((read = fs.readSync(fd, buf, 0, buf.length, null)) > 0) {
      hash.update(buf.subarray(0, read));
    }
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest("hex");
}

function childEnv() {
  return { ...process.env, REA_ANALYSIS_PROVIDER: "ghidra" };
}

function runRea(rea, args) {
  return spawnSync(rea, args, {
    encoding: "utf8",
    env: childEnv(),
    maxBuffer: 32 * 1024 * 1024,
  });
}

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function providerReady(report) {
  if (!report || report.healthy !== true) return false;
  const inspections = Array.isArray(report.providerInspections) ? report.providerInspections : [];
  for (const row of inspections) {
    const id = row && (row.provider_id || row.provider || row.id || row.name);
    if (id === "ghidra" && row.available === false) return false;
  }
  const checks = Array.isArray(report.scope_checks) ? report.scope_checks : [];
  for (const check of checks) {
    if (check && typeof check.name === "string" && check.name.startsWith("ghidra") && check.ok === false) {
      return false;
    }
  }
  return true;
}

function providerFailure(report) {
  const checks = [
    ...(Array.isArray(report?.scope_checks) ? report.scope_checks : []),
    ...(Array.isArray(report?.checks) ? report.checks : []),
  ];
  const failed = checks.find((check) => {
    return check && check.ok === false && String(check.name || "").includes("ghidra");
  });
  if (!failed) return "";
  const detail = String(failed.detail || failed.classification || "").slice(0, 200);
  return detail ? ` ${failed.name}: ${detail}.` : "";
}

function assertProvider(result) {
  if (result.error && result.error.code === "ENOENT") {
    die("ghidra provider is missing: rea CLI not found. No evidence written.", 2);
  }
  if (result.error) die(`ghidra provider is missing or not ready. ${result.error.message}. No evidence written.`, 2);
  const report = parseJson(result.stdout);
  if (result.status !== 0 || !providerReady(report)) {
    die(`ghidra provider is missing or not ready.${providerFailure(report)} No evidence written.`, 2);
  }
}

function readAnalysis(result) {
  if (result.error && result.error.code === "ENOENT") {
    die("ghidra provider is missing: rea CLI not found. No evidence written.", 2);
  }
  if (result.error) die(`rea analyze failed: ${result.error.message}. No evidence written.`);
  if (result.status !== 0) {
    const detail = String(result.stderr || "").trim().slice(0, 200);
    die(`rea analyze failed (exit ${result.status}). ${detail} No evidence written.`.replace(/\s+/g, " "));
  }
  const parsed = parseJson(result.stdout);
  if (!parsed) die("rea analyze did not return JSON. No evidence written.");
  return parsed;
}

function overviewNode(parsed) {
  const candidates = [
    parsed?.normalized_result,
    parsed?.result?.normalized_result,
    parsed?.result,
    parsed,
  ];
  for (const candidate of candidates) {
    if (!isObject(candidate)) continue;
    const hasOverview = OVERVIEW_KEYS.some((key) => Object.hasOwn(candidate, key));
    if (hasOverview || Array.isArray(candidate.segments)) return candidate;
  }
  return null;
}

function plainMeta(value, depth = 0) {
  if (typeof value === "string") return value.length > 200 ? undefined : value;
  if (typeof value === "number" || typeof value === "boolean" || value === null) return value;
  if (!isObject(value) || depth > 3) return undefined;
  const out = {};
  for (const [key, item] of Object.entries(value)) {
    if (DROP_KEY.test(key)) continue;
    const next = plainMeta(item, depth + 1);
    if (next !== undefined) out[key] = next;
  }
  return out;
}

function projectSegment(segment) {
  if (!isObject(segment)) return null;
  const copy = {};
  for (const key of SEGMENT_KEYS) {
    const value = segment[key];
    if (typeof value === "string" || typeof value === "number") copy[key] = value;
  }
  return copy;
}

function namesBinary(document, binaryAbs) {
  if (typeof document !== "string" || document.length === 0 || document.length > 4096) return false;
  const base = path.basename(binaryAbs);
  return document === binaryAbs || document === base || path.basename(document) === base;
}

function projectOverview(node, binaryAbs) {
  const dropped = new Set();
  if (!node) return { overview: null, dropped: [] };
  for (const key of Object.keys(node)) {
    if (DROP_KEY.test(key)) dropped.add(key);
  }
  const overview = {};
  if (typeof node.image_base === "string" && node.image_base.length > 0 && node.image_base.length <= 64) {
    overview.image_base = node.image_base;
  }
  for (const key of COUNT_KEYS) {
    if (typeof node[key] === "number" && Number.isFinite(node[key])) overview[key] = node[key];
  }
  const coverage = plainMeta(node.inventory_coverage);
  if (coverage !== undefined) overview.inventory_coverage = coverage;
  if (namesBinary(node.document, binaryAbs)) overview.document_name = path.basename(binaryAbs);
  else if (typeof node.document === "string") dropped.add("document");
  if (Array.isArray(node.segments)) {
    const kept = node.segments.slice(0, SEGMENT_CAP).map(projectSegment).filter(Boolean);
    overview.segments = kept;
    if (node.segments.length > SEGMENT_CAP) overview.segments_omitted = node.segments.length - SEGMENT_CAP;
  }
  return { overview, dropped: [...dropped].sort() };
}

function writeEvidence(dest, evidence) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const tmp = path.join(path.dirname(dest), `.ghidra-evidence.${process.pid}.json`);
  fs.writeFileSync(tmp, `${JSON.stringify(evidence, null, 2)}\n`);
  fs.renameSync(tmp, dest);
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!JOB_RE.test(opts.job)) die(`job must be a single path segment matching ${JOB_RE}`);
  const binaryAbs = path.resolve(opts.binary);
  if (!fs.existsSync(binaryAbs) || !fs.statSync(binaryAbs).isFile()) die(`binary not found: ${binaryAbs}`);
  const dest = path.join(path.resolve(opts.workspace), opts.job, "ghidra-evidence.json");
  assertOutsideTarget(binaryAbs, dest);

  console.error("Ghidra via REA: cold start is minute-scale. Default provider startup deadline is 330000 ms. open_binary selects the provider; the first Ghidra-backed query starts import and auto-analysis.");
  assertProvider(runRea(opts.rea, ["doctor", "--provider", "ghidra", "--format", "json"]));

  const parsed = opts.fromJson
    ? readCaptured(opts.fromJson)
    : readAnalysis(runRea(opts.rea, ["analyze", binaryAbs, "--provider", "ghidra", "--format", "json"]));
  const projected = projectOverview(overviewNode(parsed), binaryAbs);
  const evidence = {
    schema: "ui-reskin-pdr.ghidra-evidence.v1",
    provenance: "ghidra",
    via: "rea",
    entry: opts.fromJson ? "mcp-json" : "cli",
    binary: binaryAbs,
    binary_sha256: sha256(binaryAbs),
    provider_id: "ghidra",
    selection: {
      provider_id: "ghidra",
      preferred: "MCP open_binary with provider_id ghidra, or REA_ANALYSIS_PROVIDER=ghidra",
      used: opts.fromJson ? "from-json" : "rea analyze --provider ghidra --format json",
    },
    section_4_paths: [],
    overview: projected.overview,
    dropped: projected.dropped,
    limitations: [
      "Native evidence describes the binary. It is not a source tree.",
      "PDR section 4 paths must come from ui-pack.sh or recovered source. Do not invent them from decompile text or from this file.",
    ],
  };
  writeEvidence(dest, evidence);
  console.log(dest);
}

function readCaptured(file) {
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) die(`REA JSON not found: ${file}. No evidence written.`);
  const parsed = parseJson(fs.readFileSync(file, "utf8"));
  if (!parsed) die("REA JSON was not valid JSON. No evidence written.");
  return parsed;
}

main();
