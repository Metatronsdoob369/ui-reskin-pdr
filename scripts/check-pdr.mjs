#!/usr/bin/env node
// check-pdr.mjs — mechanical checks for a high-level re-skin PDR.
// Usage: node scripts/check-pdr.mjs <PDR.md> <inventory.json> [--repo <target-repo>]

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const sourcesPath = path.join(here, "..", "vendor", "design-taste", "sources.json");

function die(message) {
  console.error(message);
  process.exit(1);
}

function parseArgs(argv) {
  const positional = [];
  let repo = null;
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--repo") {
      repo = argv[++i];
      if (!repo) die("usage: node scripts/check-pdr.mjs <PDR.md> <inventory.json> [--repo <target-repo>]");
    } else if (argv[i].startsWith("-")) {
      die(`unknown option ${argv[i]}`);
    } else {
      positional.push(argv[i]);
    }
  }
  if (positional.length !== 2) {
    die("usage: node scripts/check-pdr.mjs <PDR.md> <inventory.json> [--repo <target-repo>]");
  }
  return { pdrPath: positional[0], inventoryPath: positional[1], repo };
}

function insideRoot(rootReal, candidate) {
  const rel = path.relative(rootReal, candidate);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

function resolved(file) {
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

function section(text, heading) {
  const re = new RegExp(`^## ${heading}\\s*$`, "im");
  const match = re.exec(text);
  if (!match) return "";
  const rest = text.slice(match.index + match[0].length);
  const next = rest.search(/^## /m);
  return next === -1 ? rest : rest.slice(0, next);
}

function tableRows(sectionText) {
  return sectionText
    .split("\n")
    .filter((line) => line.trim().startsWith("|"))
    .map((line) => line.split("|").slice(1, -1).map((cell) => cell.trim()))
    .filter((cells) => cells.length > 0 && !cells.every((cell) => /^:?-+:?$/.test(cell)));
}

function allowedSources(sources) {
  return sources.filter((source) => {
    return (source.status === "recommend" || source.status === "demo-only") && !/design atlas/i.test(source.name);
  });
}

function sourcePresent(text, source) {
  const names = [source.name, source.name.split("(")[0].trim()];
  if (source.url) names.push(source.url.replace(/\/$/, ""));
  const hay = text.toLowerCase();
  return names.some((name) => name && hay.includes(name.toLowerCase()));
}

function collectPaths(inventory) {
  const paths = new Set(["inventory.json", "PDR.md"]);
  for (const route of inventory.routes || []) paths.add(route.file);
  for (const component of inventory.components || []) paths.add(component.file);
  for (const file of inventory.framework?.evidence || []) paths.add(file);
  for (const file of inventory.styling?.evidence || []) paths.add(file);
  if (inventory.product?.readme) paths.add(inventory.product.readme);
  for (const kind of ["color", "type", "spacing", "radius", "motion"]) {
    for (const token of inventory.tokens?.[kind] || []) paths.add(token.file);
  }
  for (const kind of Object.keys(inventory.tokens?.utilities || {})) {
    for (const token of inventory.tokens.utilities[kind]) paths.add(token.file);
  }
  return paths;
}

function importCountFor(inventory, file) {
  const component = (inventory.components || []).find((item) => item.file === file);
  if (component) return component.importCount;
  const route = (inventory.routes || []).find((item) => item.file === file);
  if (route) return route.importCount;
  return null;
}

function main() {
  const { pdrPath, inventoryPath, repo } = parseArgs(process.argv.slice(2));
  if (!fs.existsSync(pdrPath)) die(`PDR not found: ${pdrPath}`);
  if (!fs.existsSync(inventoryPath)) die(`inventory not found: ${inventoryPath}`);
  const errors = [];
  const pdr = fs.readFileSync(pdrPath, "utf8");
  const inventory = JSON.parse(fs.readFileSync(inventoryPath, "utf8"));
  const sources = JSON.parse(fs.readFileSync(sourcesPath, "utf8"));

  if (repo) {
    if (!fs.existsSync(repo)) die(`repo not found: ${repo}`);
    const rootReal = fs.realpathSync(path.resolve(repo));
    for (const file of [pdrPath, inventoryPath]) {
      if (insideRoot(rootReal, resolved(file))) {
        errors.push(`output is inside the target repo: ${file}`);
      }
    }
  }

  const tokens = section(pdr, "Token changes");
  if (!tokens) errors.push("missing ## Token changes");
  const tokenRows = tableRows(tokens);
  const tokenHeader = tokenRows[0] || [];
  const tokenBody = tokenRows.slice(1);
  for (const required of ["color", "type", "spacing", "radius", "motion"]) {
    if (!tokenBody.some((row) => (row[0] || "").toLowerCase() === required)) {
      errors.push(`token table is missing ${required}`);
    }
  }
  if (!tokenHeader.some((cell) => /before/i.test(cell)) || !tokenHeader.some((cell) => /after/i.test(cell))) {
    errors.push("token table needs Before and After columns");
  }

  const screens = section(pdr, "Main screens");
  if (!screens) errors.push("missing ## Main screens");
  if (!/Before:/.test(screens) || !/After:/.test(screens)) {
    errors.push("main screens need a Before and an After");
  }

  const swaps = section(pdr, "Swap list");
  if (!swaps) errors.push("missing ## Swap list");
  const swapRows = tableRows(swaps);
  const swapHeader = (swapRows[0] || []).map((cell) => cell.toLowerCase());
  const fileCol = swapHeader.indexOf("file");
  const importsCol = swapHeader.indexOf("imports");
  const sourceCol = swapHeader.indexOf("source");
  if (fileCol < 0 || importsCol < 0 || sourceCol < 0) {
    errors.push("swap table needs File, Imports, and Source columns");
  }

  const allowed = allowedSources(sources);
  for (const source of sources) {
    if (!sourcePresent(pdr, source)) continue;
    const ok = allowed.includes(source);
    if (!ok) errors.push(`source is not allowed: ${source.name} (${source.status})`);
  }

  const known = collectPaths(inventory);
  const cited = new Set();
  const pathRe = /(?<![A-Za-z0-9_./-])((?:[\w.@-]+\/)+[\w.@\[\]-]+\.(?:astro|tsx|jsx|vue|svelte|css|scss|sass|less|mjs|cjs|ts|js|mdx|json|html|md))(?![\w./-])/g;
  for (const match of pdr.matchAll(pathRe)) cited.add(match[1]);
  let citedRoute = false;
  for (const file of cited) {
    if (!known.has(file)) errors.push(`path is not in the inventory: ${file}`);
    if ((inventory.routes || []).some((route) => route.file === file)) citedRoute = true;
  }
  if (!citedRoute) errors.push("PDR cites no route file from the inventory");

  for (const row of swapRows.slice(1)) {
    const file = (row[fileCol] || "").replace(/`/g, "");
    const sourceCell = row[sourceCol] || "";
    const imports = Number(row[importsCol]);
    if (!known.has(file)) errors.push(`swap file is not in the inventory: ${file || "(empty)"}`);
    const expected = importCountFor(inventory, file);
    if (expected != null && imports !== expected) {
      errors.push(`swap import count for ${file} is ${imports}, inventory says ${expected}`);
    }
    const namesSource = allowed.some((source) => sourcePresent(sourceCell, source));
    if (!/no strong match/i.test(sourceCell) && !namesSource) {
      errors.push(`swap source for ${file || "a row"} is not "no strong match" or a recommend/demo-only source`);
    }
  }

  if (errors.length > 0) {
    for (const error of errors) console.error(error);
    process.exit(1);
  }
  console.log(`ok ${path.resolve(pdrPath)}`);
}

main();
