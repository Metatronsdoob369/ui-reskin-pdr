#!/usr/bin/env node
// inventory.mjs — read-only UI inventory. No network. Writes inventory.json only
// under <output-dir>, which must resolve outside <repo-dir>.
// Usage: node scripts/inventory.mjs <repo-dir> <output-dir> [--cap N]

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const PRUNE = new Set([
  ".git", "node_modules", "dist", "build", ".next", ".nuxt", ".svelte-kit",
  "coverage", ".turbo", ".cache", "vendor", "__pycache__", ".venv", "target",
  "out", "storybook-static", ".output", ".vercel", ".netlify", "3rdparty",
  "third_party", "third-party", "ThirdParty", "bower_components", "jspm_packages",
  ".yarn", ".pnpm-store", ".astro", "playwright-report",
]);

const SOURCE_EXT = new Set([
  ".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs", ".astro", ".vue", ".svelte",
  ".mdx", ".css", ".scss", ".sass", ".less",
]);

const VIEW_EXT = new Set([".tsx", ".jsx", ".vue", ".svelte", ".astro"]);
const RESOLVE_EXT = [".tsx", ".ts", ".jsx", ".js", ".mjs", ".cjs", ".astro", ".vue", ".svelte", ".mdx"];
const FILE_LIMIT = 8000;
const ROUTE_LIMIT = 80;
const TOKEN_LIMIT = 40;
const MAX_BYTES = 600_000;
const IMPORTER_LIST = 20;

const FRAMEWORK_LABEL = {
  next: "Next.js",
  astro: "Astro",
  nuxt: "Nuxt",
  sveltekit: "SvelteKit",
  "vite-react": "Vite + React",
  vue: "Vue",
  unknown: "unknown",
};

function die(message, code = 1) {
  console.error(message);
  process.exit(code);
}

function parseArgs(argv) {
  let cap = 40;
  const positional = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--cap" || arg.startsWith("--cap=")) {
      const raw = arg === "--cap" ? argv[++i] : arg.slice("--cap=".length);
      cap = Number(raw);
      if (!Number.isInteger(cap) || cap < 1 || cap > 500) {
        die("--cap must be an integer from 1 to 500");
      }
    } else if (arg.startsWith("-")) {
      die(`unknown option ${arg}`);
    } else {
      positional.push(arg);
    }
  }
  if (positional.length !== 2) {
    die("usage: node scripts/inventory.mjs <repo-dir> <output-dir> [--cap N]");
  }
  return { repoArg: positional[0], outputArg: positional[1], cap };
}

function insideRoot(rootReal, candidate) {
  const rel = path.relative(rootReal, candidate);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

function resolveOutside(rootReal, outputArg) {
  const abs = path.resolve(outputArg);
  let cursor = abs;
  const missing = [];
  while (!fs.existsSync(cursor)) {
    const parent = path.dirname(cursor);
    if (parent === cursor) die(`cannot resolve output path ${outputArg}`);
    missing.push(path.basename(cursor));
    cursor = parent;
  }
  let base;
  try {
    base = fs.realpathSync(cursor);
  } catch {
    die(`cannot resolve output path ${outputArg}`);
  }
  const full = path.join(base, ...missing.reverse());
  if (insideRoot(rootReal, full)) {
    die(`refusing to write inside the target repo: ${full}`, 2);
  }
  return full;
}

function git(root, args) {
  try {
    return execFileSync("git", ["-C", root, ...args], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return null;
  }
}

function walk(dir, files) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const ent of entries) {
    if (ent.isSymbolicLink()) continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (PRUNE.has(ent.name)) continue;
      walk(full, files);
    } else if (ent.isFile()) {
      files.push(full);
    }
  }
}

function relPosix(rootReal, abs) {
  return path.relative(rootReal, abs).split(path.sep).join("/");
}

function isTestPath(rel) {
  const parts = rel.split("/");
  if (parts.some((part) => part === "__tests__" || part === "__mocks__" || part === "e2e" || part === "tests" || part === "test")) {
    return true;
  }
  return /\.(test|spec|stories)\.[^.]+$/.test(parts[parts.length - 1] || "");
}

function skipName(base) {
  if (base === ".env" || base.startsWith(".env.")) return true;
  if (base.endsWith(".pem") || base.endsWith(".key")) return true;
  return /credentials|id_rsa|secret/i.test(base);
}

function tainted(value) {
  return /sk-[A-Za-z0-9]{8,}|AKIA[0-9A-Z]{8}|-----BEGIN |api[_-]?key|password/i.test(value);
}

function readText(abs) {
  let stat;
  try {
    stat = fs.statSync(abs);
  } catch {
    return null;
  }
  if (!stat.isFile() || stat.size > MAX_BYTES) return null;
  let buf;
  try {
    buf = fs.readFileSync(abs);
  } catch {
    return null;
  }
  if (buf.subarray(0, 8000).includes(0)) return null;
  return buf.toString("utf8");
}

function parseJsonc(text) {
  const stripped = text
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
  return JSON.parse(stripped);
}

function readPkg(abs) {
  const text = readText(abs);
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function depsOf(pkg) {
  return {
    ...(pkg.peerDependencies || {}),
    ...(pkg.devDependencies || {}),
    ...(pkg.dependencies || {}),
  };
}

function frameworkOf(deps) {
  if (deps.next) return { id: "next", version: deps.next };
  if (deps.astro) return { id: "astro", version: deps.astro };
  if (deps.nuxt || deps.nuxt3) return { id: "nuxt", version: deps.nuxt || deps.nuxt3 };
  if (deps["@sveltejs/kit"]) return { id: "sveltekit", version: deps["@sveltejs/kit"] };
  if (deps.vite && (deps.react || deps["react-dom"])) return { id: "vite-react", version: deps.vite };
  if (deps.vue) return { id: "vue", version: deps.vue };
  return { id: "unknown", version: null };
}

function loadAliases(rootReal, jsonFiles) {
  const aliases = [];
  const queue = jsonFiles
    .map((abs) => ({ abs, rel: relPosix(rootReal, abs) }))
    .filter((item) => /(^|\/)(tsconfig[^/]*|jsconfig)\.json$/.test(item.rel))
    .filter((item) => item.rel.split("/").length <= 4)
    .sort((a, b) => a.rel.split("/").length - b.rel.split("/").length || a.rel.localeCompare(b.rel));
  const seen = new Set();

  for (let i = 0; i < queue.length; i += 1) {
    const cfg = queue[i];
    if (seen.has(cfg.abs)) continue;
    seen.add(cfg.abs);
    const text = readText(cfg.abs);
    if (!text) continue;
    let json;
    try {
      json = parseJsonc(text);
    } catch {
      continue;
    }
    const options = json.compilerOptions || {};
    const base = options.baseUrl
      ? path.resolve(path.dirname(cfg.abs), options.baseUrl)
      : path.dirname(cfg.abs);
    const paths = options.paths || {};
    for (const [pattern, targets] of Object.entries(paths)) {
      if (!pattern.includes("*") || !Array.isArray(targets)) continue;
      aliases.push({
        head: pattern.slice(0, pattern.indexOf("*")),
        tail: pattern.slice(pattern.indexOf("*") + 1),
        base,
        targets,
      });
    }
    if (typeof json.extends === "string" && json.extends.startsWith(".")) {
      const parent = path.resolve(path.dirname(cfg.abs), json.extends);
      if (!seen.has(parent) && insideRoot(rootReal, parent) && fs.existsSync(parent)) {
        queue.push({ abs: parent, rel: relPosix(rootReal, parent) });
      }
    }
  }
  return aliases;
}

function applyAlias(spec, aliases) {
  const hits = [];
  for (const alias of aliases) {
    if (!spec.startsWith(alias.head)) continue;
    if (alias.tail && !spec.endsWith(alias.tail)) continue;
    const rest = spec.slice(alias.head.length, spec.length - alias.tail.length);
    if (rest.includes("..")) continue;
    for (const target of alias.targets) {
      const star = target.indexOf("*");
      const replaced = star === -1 ? target : target.slice(0, star) + rest + target.slice(star + 1);
      hits.push(path.resolve(alias.base, replaced));
    }
  }
  return hits;
}

function resolveSpecifier(fromAbs, spec, rootReal, aliases) {
  const clean = spec.split("?")[0].split("#")[0];
  if (!clean || clean.startsWith("node:") || clean.startsWith("bun:")) return null;
  let bases = [];
  if (clean.startsWith(".")) bases = [path.resolve(path.dirname(fromAbs), clean)];
  else bases = applyAlias(clean, aliases);
  if (bases.length === 0) return null;

  for (const base of bases) {
    const candidates = path.extname(base)
      ? [base]
      : [...RESOLVE_EXT.map((ext) => base + ext), ...RESOLVE_EXT.map((ext) => path.join(base, `index${ext}`))];
    for (const candidate of candidates) {
      let real;
      try {
        if (!fs.existsSync(candidate)) continue;
        real = fs.realpathSync(candidate);
      } catch {
        continue;
      }
      if (!insideRoot(rootReal, real) || real === rootReal) continue;
      return real;
    }
  }
  return null;
}

function extractSpecifiers(text) {
  const specs = [];
  const re = /\bfrom\s*['"]([^'"]+)['"]|(?:^|[;\n])\s*import\s+['"]([^'"]+)['"]|\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)|\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
  for (const match of text.matchAll(re)) {
    const spec = match[1] || match[2] || match[3] || match[4];
    if (spec) specs.push(spec);
  }
  return specs;
}

function routeKind(rel) {
  if (isTestPath(rel)) return null;
  if (/^(src\/)?app\/(.*\/)?page\.(tsx|jsx|js|mdx)$/.test(rel)) return "next-app";
  if (/^src\/pages\/.+\.(astro|md)$/.test(rel)) return "astro";
  if (/^(src\/)?pages\/(?!api\/).+\.(tsx|jsx|js|mdx)$/.test(rel) && !/\/_(app|document|error)\.[^/]+$/.test(rel)) {
    return "next-pages";
  }
  if (/^src\/routes\/(?:.*\/)?\+page\.svelte$/.test(rel)) return "sveltekit";
  if (/^(src\/)?pages\/.+\.vue$/.test(rel)) return "nuxt";
  return null;
}

function routePath(rel, kind) {
  let rest = rel;
  if (kind === "next-app") rest = rel.replace(/^(src\/)?app\//, "").replace(/\/?page\.(tsx|jsx|js|mdx)$/, "");
  if (kind === "astro") rest = rel.replace(/^src\/pages\//, "").replace(/\.(astro|md|mdx)$/, "");
  if (kind === "next-pages") rest = rel.replace(/^(src\/)?pages\//, "").replace(/\.(tsx|jsx|js|mdx)$/, "");
  if (kind === "sveltekit") rest = rel.replace(/^src\/routes\//, "").replace(/(?:^|\/)\+page\.svelte$/, "");
  if (kind === "nuxt") rest = rel.replace(/^(src\/)?pages\//, "").replace(/\.vue$/, "");
  let parts = rest.split("/").filter(Boolean);
  if (kind === "next-app" || kind === "sveltekit") {
    parts = parts.filter((part) => !/^\([^)]+\)$/.test(part) && !part.startsWith("@"));
  }
  if (parts[parts.length - 1] === "index") parts.pop();
  return `/${parts.join("/")}`;
}

function componentName(rel) {
  const base = path.basename(rel, path.extname(rel));
  const parent = path.basename(path.dirname(rel));
  const generic = new Set(["page", "layout", "template", "loading", "error", "not-found", "global-error", "default", "index"]);
  const raw = generic.has(base) ? `${parent}-${base}` : base;
  const parts = raw.split(/[^A-Za-z0-9]+/).filter(Boolean);
  if (parts.length === 0) return base;
  return parts.map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join("");
}

function isViewComponent(rel) {
  if (isTestPath(rel) || routeKind(rel)) return false;
  if (rel.endsWith(".d.ts")) return false;
  return VIEW_EXT.has(path.extname(rel));
}

function bucketFor(name, value) {
  const n = name.toLowerCase();
  const v = value.trim().toLowerCase();
  if (n.includes("radius") || n.includes("rounded")) return "radius";
  if (/ease|duration|motion|transition|animate|delay/.test(n) || /cubic-bezier|\d+(\.\d+)?m?s\b/.test(v)) return "motion";
  if (/^(font-family|font-size|letter-spacing|line-height)$/.test(n) || /font|typeface|tracking/.test(n) || /sans-serif|monospace|serif/.test(v)) {
    return "type";
  }
  if (/space|gutter|gap|pad|margin|nav-h|measure/.test(n)) return "spacing";
  if (/color|bg|background|foreground|ink|paper|accent|olive|ember|muted|graphite|tan|canvas|surface|danger|warn|ghost|faint|line/.test(n)) {
    return "color";
  }
  if (/^#([0-9a-f]{3,8})\b/.test(v) || /^(rgb|hsl|oklch|color-mix)\(/.test(v)) return "color";
  if (/^(\d+(\.\d+)?(px|rem|em)|clamp\()/.test(v)) return "spacing";
  return null;
}

function isGlobalStyle(rel) {
  const base = path.basename(rel).toLowerCase();
  return /global|theme|token/.test(base) || base === "globals.css" || rel.includes("/styles/");
}

function pushToken(buckets, seen, kind, entry) {
  if (!kind || tainted(entry.value) || entry.value.length > 180) return;
  const key = `${kind}|${entry.name}|${entry.value}|${entry.file}`;
  if (seen.has(key)) return;
  seen.add(key);
  buckets[kind].push(entry);
}

function harvestTokens(styleFiles, viewFiles, rootReal) {
  const buckets = { color: [], type: [], spacing: [], radius: [], motion: [] };
  const seen = new Set();
  const ordered = [...styleFiles].sort((a, b) => {
    const ar = relPosix(rootReal, a);
    const br = relPosix(rootReal, b);
    const ag = isGlobalStyle(ar) ? 0 : 1;
    const bg = isGlobalStyle(br) ? 0 : 1;
    return ag - bg || ar.split("/").length - br.split("/").length || ar.localeCompare(br);
  });

  for (const abs of ordered) {
    const rel = relPosix(rootReal, abs);
    const text = readText(abs);
    if (!text) continue;
    for (const match of text.matchAll(/(^|[^\w-])(--[\w-]+)\s*:\s*([^;{}]+);/g)) {
      const name = match[2];
      const value = match[3].trim().replace(/\s+/g, " ");
      pushToken(buckets, seen, bucketFor(name, value), { name, value, file: rel });
    }
    if (text.includes("prefers-reduced-motion")) {
      pushToken(buckets, seen, "motion", {
        name: "prefers-reduced-motion",
        value: "declared",
        file: rel,
      });
    }
    if (!isGlobalStyle(rel)) continue;
    for (const match of text.matchAll(/([^{}@][^{}]*)\{([^{}]*)\}/g)) {
      const selector = match[1].replace(/\s+/g, " ").trim().slice(0, 80);
      const body = match[2];
      const decl = /(?:^|;)\s*(border-radius|font-family|font-size|transition|animation|padding-block|padding-inline|padding|gap|letter-spacing)\s*:\s*([^;]+)/g;
      for (const item of body.matchAll(decl)) {
        const value = item[2].trim().replace(/\s+/g, " ");
        if (value.startsWith("var(") || value.length > 160) continue;
        pushToken(buckets, seen, bucketFor(item[1], value), {
          name: item[1],
          value,
          file: rel,
          selector,
        });
      }
    }
  }

  for (const kind of Object.keys(buckets)) {
    const props = buckets[kind].filter((item) => item.name.startsWith("--") || item.name === "prefers-reduced-motion");
    const raw = buckets[kind].filter((item) => !item.name.startsWith("--") && item.name !== "prefers-reduced-motion");
    buckets[kind] = [...props, ...raw].slice(0, TOKEN_LIMIT);
  }

  const literalCounts = new Map();
  const utilityCounts = {
    spacing: new Map(),
    radius: new Map(),
    motion: new Map(),
    color: new Map(),
  };
  const utilityRe = {
    spacing: /\b(?:p|px|py|pt|pr|pb|pl|m|mx|my|mt|mr|mb|ml|gap|gap-x|gap-y|space-x|space-y|max-w)-(?:\[[^\]]+\]|\d+(?:\.\d+)?|none|px|auto|xs|sm|md|lg|xl|2xl|3xl|4xl|5xl|6xl|7xl|full|screen|prose)\b/g,
    radius: /\brounded(?:-(?:none|sm|md|lg|xl|2xl|3xl|full|\[[^\]]+\]))?(?![\w-])/g,
    motion: /(?:^|[\s"'`])(transition(?:-(?:all|colors|opacity|transform|shadow))?|duration-(?:\d+|\[[^\]]+\])|ease-(?:in-out|linear|in|out)|animate-[\w-]+)(?=$|[\s"'`])/g,
    color: /\b(?:text|bg|border|fill|stroke)-(?:white|black|transparent|current|(?:red|amber|emerald|green|blue|slate|gray|zinc|neutral|orange|yellow)-(?:50|100|200|300|400|500|600|700|800|900|950))\b/g,
  };

  for (const abs of viewFiles) {
    const rel = relPosix(rootReal, abs);
    const text = readText(abs);
    if (!text) continue;
    for (const match of text.matchAll(/#[0-9a-fA-F]{3,8}\b/g)) {
      const value = match[0].toLowerCase();
      const key = `${value}|${rel}`;
      literalCounts.set(key, (literalCounts.get(key) || 0) + 1);
    }
    const classText = [...text.matchAll(/\b(?:class|className|class:list)\s*=\s*(?:"([^"]*)"|'([^']*)'|\{`([^`]*)`\})/g)]
      .map((match) => match[1] || match[2] || match[3] || "")
      .join("\n");
    for (const [kind, re] of Object.entries(utilityRe)) {
      const haystack = kind === "motion" ? classText : text;
      for (const match of haystack.matchAll(re)) {
        const name = match[1] || match[0];
        const current = utilityCounts[kind].get(name) || { count: 0, files: new Map() };
        current.count += 1;
        current.files.set(rel, (current.files.get(rel) || 0) + 1);
        utilityCounts[kind].set(name, current);
      }
    }
  }

  const literals = [...literalCounts.entries()]
    .map(([key, count]) => {
      const splitAt = key.indexOf("|");
      return { name: "literal", value: key.slice(0, splitAt), file: key.slice(splitAt + 1), count };
    })
    .filter((item) => {
      const definedInSameFile = buckets.color.some((token) => token.file === item.file && token.value.toLowerCase() === item.value);
      return !definedInSameFile && !tainted(item.value);
    })
    .sort((a, b) => b.count - a.count || a.file.localeCompare(b.file))
    .slice(0, 8);
  buckets.color = [...buckets.color, ...literals].slice(0, TOKEN_LIMIT + 8);

  const utilities = {};
  for (const [kind, map] of Object.entries(utilityCounts)) {
    utilities[kind] = [...map.entries()]
      .map(([name, info]) => {
        const file = [...info.files.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
        return { name, count: info.count, file };
      })
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
      .slice(0, 8);
  }

  return { tokens: buckets, utilities };
}

function readmeInfo(rootReal) {
  for (const name of ["README.md", "readme.md", "README"]) {
    const abs = path.join(rootReal, name);
    if (!fs.existsSync(abs)) continue;
    const text = readText(abs);
    if (!text) return { file: name, title: null };
    const match = text.slice(0, 4000).match(/^#\s+(.+)$/m);
    const title = match ? match[1].trim().slice(0, 140) : null;
    return { file: name, title: title && !tainted(title) ? title : null };
  }
  return { file: null, title: null };
}

function stylingOf(pkgs, styleRels, styleTextByRel) {
  let twVersion = null;
  let emotion = false;
  let styled = false;
  const evidence = [];
  const sorted = [...pkgs].sort((a, b) => a.rel.split("/").length - b.rel.split("/").length || a.rel.localeCompare(b.rel));
  for (const pkg of sorted) {
    const deps = depsOf(pkg.json);
    if (!twVersion && deps.tailwindcss) twVersion = deps.tailwindcss;
    if (deps["styled-components"]) styled = true;
    if (deps["@emotion/react"] || deps["@emotion/styled"]) emotion = true;
  }
  let hasV4 = false;
  let hasV3Directive = false;
  let moduleCss = false;
  for (const rel of styleRels) {
    const text = styleTextByRel.get(rel) || "";
    if (/@import\s+['"]tailwindcss['"]/.test(text) || /@theme\b/.test(text)) hasV4 = true;
    if (/@tailwind\s+(base|components|utilities)/.test(text)) hasV3Directive = true;
    if (rel.endsWith(".module.css")) moduleCss = true;
    if (/tailwind\.config\.[cm]?[jt]s$/.test(rel) || /postcss\.config\.[cm]?[jt]s$/.test(rel) || rel.endsWith(".css") || rel.endsWith(".scss")) {
      evidence.push(rel);
    }
  }
  const major = twVersion ? Number(String(twVersion).replace(/^[^\d]*/, "").split(".")[0]) : null;
  let id = "none";
  if (hasV4 || major >= 4) id = "tailwind-v4";
  else if (major === 3 || hasV3Directive || evidence.some((rel) => /tailwind\.config/.test(rel))) id = "tailwind-v3";
  else if (moduleCss) id = "css-modules";
  else if (styled) id = "styled-components";
  else if (emotion) id = "emotion";
  else if (styleRels.some((rel) => rel.endsWith(".css") || rel.endsWith(".scss"))) id = "css";

  const names = {
    "tailwind-v4": "Tailwind CSS v4",
    "tailwind-v3": "Tailwind CSS v3",
    "css-modules": "CSS Modules",
    "styled-components": "styled-components",
    emotion: "Emotion",
    css: "CSS",
    none: "none",
  };
  const customProperties = [...styleTextByRel.values()].some((text) => /--[\w-]+\s*:/.test(text));
  return {
    id,
    name: names[id],
    version: id.startsWith("tailwind") ? twVersion : null,
    customProperties,
    evidence: [...new Set(evidence)].sort((a, b) => a.split("/").length - b.split("/").length || a.localeCompare(b)).slice(0, 12),
  };
}

function main() {
  const { repoArg, outputArg, cap } = parseArgs(process.argv.slice(2));
  const repoResolved = path.resolve(repoArg);
  if (!fs.existsSync(repoResolved) || !fs.statSync(repoResolved).isDirectory()) {
    die(`repo directory not found: ${repoArg}`);
  }
  const rootReal = fs.realpathSync(repoResolved);
  const outputDir = resolveOutside(rootReal, outputArg);

  const absFiles = [];
  walk(rootReal, absFiles);
  const files = absFiles
    .map((abs) => ({ abs, rel: relPosix(rootReal, abs) }))
    .filter((item) => !skipName(path.basename(item.rel)) && !item.rel.split("/").some((part) => skipName(part)));

  const pkgs = [];
  for (const item of files) {
    if (path.basename(item.rel) !== "package.json") continue;
    if (item.rel.split("/").length > 4) continue;
    const json = readPkg(item.abs);
    if (!json) continue;
    pkgs.push({ ...item, json });
  }
  const frameworkCandidates = pkgs
    .map((pkg) => ({ ...pkg, fw: frameworkOf(depsOf(pkg.json)) }))
    .filter((pkg) => pkg.fw.id !== "unknown")
    .sort((a, b) => a.rel.split("/").length - b.rel.split("/").length || a.rel.localeCompare(b.rel));
  const chosen = frameworkCandidates[0] || null;
  const framework = {
    id: chosen ? chosen.fw.id : "unknown",
    name: FRAMEWORK_LABEL[chosen ? chosen.fw.id : "unknown"],
    version: chosen ? chosen.fw.version : null,
    evidence: chosen ? [chosen.rel] : [],
  };
  const productName = chosen?.json?.name || path.basename(rootReal);

  const aliases = loadAliases(rootReal, files.filter((item) => item.rel.endsWith(".json")).map((item) => item.abs));

  const source = files
    .filter((item) => SOURCE_EXT.has(path.extname(item.rel)) && !isTestPath(item.rel))
    .sort((a, b) => a.rel.split("/").length - b.rel.split("/").length || a.rel.localeCompare(b.rel));
  const fileLimitHit = source.length > FILE_LIMIT;
  const scanned = source.slice(0, FILE_LIMIT);

  const textByAbs = new Map();
  const styleFiles = [];
  const styleTextByRel = new Map();
  const viewFiles = [];
  let filesRead = 0;
  for (const item of scanned) {
    const ext = path.extname(item.rel);
    const interesting = VIEW_EXT.has(ext) || ext === ".css" || ext === ".scss" || ext === ".sass" || ext === ".less"
      || [".js", ".ts", ".mjs", ".cjs", ".mdx"].includes(ext);
    if (!interesting) continue;
    const text = readText(item.abs);
    if (text == null) continue;
    filesRead += 1;
    textByAbs.set(item.abs, text);
    if (ext === ".css" || ext === ".scss" || ext === ".sass" || ext === ".less") {
      styleFiles.push(item.abs);
      styleTextByRel.set(item.rel, text);
    }
    if (isViewComponent(item.rel) || routeKind(item.rel)) viewFiles.push(item.abs);
  }
  for (const item of files) {
    if (/tailwind\.config\.[cm]?[jt]s$/.test(item.rel) || /postcss\.config\.[cm]?[jt]s$/.test(item.rel)) {
      if (!styleTextByRel.has(item.rel)) styleTextByRel.set(item.rel, readText(item.abs) || "");
    }
  }

  const importedBy = new Map();
  for (const [abs, text] of textByAbs) {
    const importer = relPosix(rootReal, abs);
    if (isTestPath(importer)) continue;
    for (const spec of extractSpecifiers(text)) {
      const target = resolveSpecifier(abs, spec, rootReal, aliases);
      if (!target || target === abs) continue;
      const key = target;
      if (!importedBy.has(key)) importedBy.set(key, new Set());
      importedBy.get(key).add(importer);
    }
  }

  function importInfo(abs) {
    const real = fs.existsSync(abs) ? fs.realpathSync(abs) : abs;
    const importers = [...(importedBy.get(real) || importedBy.get(abs) || [])].sort();
    return {
      importCount: importers.length,
      importers: importers.slice(0, IMPORTER_LIST),
      ...(importers.length > IMPORTER_LIST ? { importersTruncated: true } : {}),
    };
  }

  const routes = [];
  const components = [];
  for (const item of scanned) {
    const kind = routeKind(item.rel);
    if (kind) {
      routes.push({
        path: routePath(item.rel, kind),
        file: item.rel,
        kind,
        ...importInfo(item.abs),
      });
      continue;
    }
    if (!isViewComponent(item.rel)) continue;
    components.push({
      name: componentName(item.rel),
      file: item.rel,
      ...importInfo(item.abs),
    });
  }

  routes.sort((a, b) => a.path.split("/").length - b.path.split("/").length || a.path.localeCompare(b.path) || a.file.localeCompare(b.file));
  components.sort((a, b) => b.importCount - a.importCount || a.file.localeCompare(b.file));
  const componentTotal = components.length;
  const routeTotal = routes.length;

  const { tokens, utilities } = harvestTokens(styleFiles, viewFiles, rootReal);
  const styling = stylingOf(pkgs, [...styleTextByRel.keys()], styleTextByRel);
  const readme = readmeInfo(rootReal);
  const commit = git(rootReal, ["rev-parse", "HEAD"]);
  const status = git(rootReal, ["status", "--porcelain"]);

  const inventory = {
    schemaVersion: 1,
    repo: {
      root: rootReal,
      name: path.basename(rootReal),
      commit,
      statusClean: status == null ? null : status.length === 0,
    },
    product: {
      name: productName,
      title: readme.title,
      readme: readme.file,
    },
    framework,
    styling,
    routes: routes.slice(0, ROUTE_LIMIT),
    routesMeta: { total: routeTotal, limit: ROUTE_LIMIT, truncated: routeTotal > ROUTE_LIMIT },
    components: components.slice(0, cap),
    cap: { limit: cap, componentTotal, applied: componentTotal > cap },
    tokens: { ...tokens, utilities },
    scan: { filesRead, fileLimitHit },
  };

  fs.mkdirSync(outputDir, { recursive: true });
  const dest = path.join(outputDir, "inventory.json");
  if (insideRoot(rootReal, dest)) die(`refusing to write inside the target repo: ${dest}`, 2);
  const tmp = path.join(outputDir, `.inventory.${process.pid}.tmp`);
  fs.writeFileSync(tmp, `${JSON.stringify(inventory, null, 2)}\n`);
  fs.renameSync(tmp, dest);
  console.log(`wrote ${dest}`);
}

main();
