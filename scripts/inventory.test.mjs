import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const inventoryScript = path.join(here, "inventory.mjs");
const checkScript = path.join(here, "check-pdr.mjs");

function run(script, args) {
  return spawnSync(process.execPath, [script, ...args], { encoding: "utf8" });
}

function write(file, body) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, body);
}

function git(cwd, args) {
  const result = spawnSync("git", args, { cwd, encoding: "utf8" });
  if (result.status !== 0) throw new Error(result.stderr || result.stdout);
  return result.stdout;
}

function initRepo(dir) {
  git(dir, ["init", "-b", "main"]);
  git(dir, ["add", "-A"]);
  git(dir, ["-c", "user.email=inventory@example.com", "-c", "user.name=inventory", "commit", "-m", "init"]);
}

test("inventory script does not use the network", () => {
  const source = fs.readFileSync(inventoryScript, "utf8");
  assert.doesNotMatch(source, /node:https|node:http|node:net|\bfetch\(|execFileSync\(\s*['"]curl/);
});

test("next app inventory, cap, secrets, and a clean git status", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "inv-next-"));
  const repo = path.join(root, "repo");
  write(path.join(repo, "package.json"), JSON.stringify({
    name: "fixture-next",
    dependencies: { next: "16.2.6", react: "19.0.0" },
    devDependencies: { tailwindcss: "^4" },
  }));
  write(path.join(repo, "tsconfig.json"), JSON.stringify({
    compilerOptions: { paths: { "@/*": ["./src/*"] } },
  }));
  write(path.join(repo, "src/app/globals.css"), `@import "tailwindcss";
:root {
  --paper: #f7f4ef;
  --ink: #141414;
  --leak: sk-THISISASECRETKEY1234567890;
}
@theme inline {
  --font-sans: "IBM Plex Sans", sans-serif;
}
`);
  write(path.join(repo, "src/app/layout.tsx"), `import "./globals.css";
export default function RootLayout() { return null; }
`);
  write(path.join(repo, "src/app/page.tsx"), `import { RegisterForm } from "./register-form";
import { Button } from "@/components/Button";
export default function Page() {
  return <main className="px-6"><RegisterForm /><Button>Go</Button></main>;
}
`);
  write(path.join(repo, "src/app/register-form.tsx"), `export function RegisterForm() {
  return <form className="gap-3 transition">ok</form>;
}
`);
  write(path.join(repo, "src/app/dashboard/[token]/page.tsx"), `export default function Dash() { return <main className="px-6">dash</main>; }
`);
  write(path.join(repo, "src/components/Button.tsx"), `export function Button() { return <button className="px-6 rounded-sm">Go</button>; }
`);
  write(path.join(repo, "src/components/Button.test.tsx"), `import { Button } from "./Button";
export const x = Button;
`);
  write(path.join(repo, "src/components/Unused.tsx"), `export function Unused() { return <div>no</div>; }
`);
  write(path.join(repo, ".env"), "SECRET=sk-THISISASECRETKEY1234567890\n");
  initRepo(repo);

  const outside = path.join(root, "out");
  const before = git(repo, ["status", "--porcelain"]);
  const result = run(inventoryScript, [repo, outside, "--cap", "1"]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(git(repo, ["status", "--porcelain"]), before);
  assert.equal(fs.existsSync(path.join(repo, "inventory.json")), false);

  const inventory = JSON.parse(fs.readFileSync(path.join(outside, "inventory.json"), "utf8"));
  assert.equal(inventory.framework.id, "next");
  assert.equal(inventory.framework.version, "16.2.6");
  assert.equal(inventory.styling.id, "tailwind-v4");
  assert.deepEqual(
    inventory.routes.map((route) => route.path).sort(),
    ["/", "/dashboard/[token]"],
  );
  assert.equal(inventory.components.length, 1);
  assert.equal(inventory.components[0].file, "src/app/register-form.tsx");
  assert.equal(inventory.components[0].importCount, 1);
  assert.equal(inventory.cap.applied, true);
  assert.ok(inventory.cap.componentTotal > 1);
  const button = inventory.cap.componentTotal;
  assert.ok(button >= 3);
  const raw = fs.readFileSync(path.join(outside, "inventory.json"), "utf8");
  assert.equal(raw.includes("sk-THISISASECRETKEY1234567890"), false);
  assert.ok(inventory.tokens.color.some((token) => token.name === "--paper" && token.value === "#f7f4ef"));
  assert.ok(inventory.tokens.type.some((token) => token.name === "--font-sans"));
  assert.ok(inventory.tokens.utilities.spacing.some((token) => token.name === "px-6"));
  assert.ok(inventory.tokens.utilities.radius.some((token) => token.name === "rounded-sm"));
  assert.ok(inventory.tokens.utilities.motion.some((token) => token.name === "transition"));

  const inside = run(inventoryScript, [repo, path.join(repo, "inside")]);
  assert.equal(inside.status, 2, inside.stderr);
  assert.equal(fs.existsSync(path.join(repo, "inside")), false);
  assert.equal(git(repo, ["status", "--porcelain"]), before);
});

test("astro inventory counts direct importers", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "inv-astro-"));
  const repo = path.join(root, "repo");
  write(path.join(repo, "package.json"), JSON.stringify({
    name: "fixture-astro",
    dependencies: { astro: "^5.13.4" },
  }));
  write(path.join(repo, "src/styles/global.css"), `:root {
  --bg: #0e0e10;
  --font-body: "Inter", sans-serif;
  --nav-h: 76px;
}
.panel { border-radius: 16px; transition: border-color 0.35s ease; }
@media (prefers-reduced-motion: reduce) {
  .panel { transition: none; }
}
`);
  write(path.join(repo, "src/components/Hero.astro"), `<div class="panel"></div>\n`);
  write(path.join(repo, "src/components/Nav.astro"), `<nav></nav>\n`);
  write(path.join(repo, "src/layouts/BaseLayout.astro"), `---
import Nav from "../components/Nav.astro";
---
<Nav />
`);
  write(path.join(repo, "src/pages/index.astro"), `---
import BaseLayout from "../layouts/BaseLayout.astro";
import Hero from "../components/Hero.astro";
---
<BaseLayout><Hero /></BaseLayout>
`);
  write(path.join(repo, "src/pages/sandbox/hero-tin.astro"), `---
import BaseLayout from "../../layouts/BaseLayout.astro";
import Hero from "../../components/Hero.astro";
---
<BaseLayout><Hero /></BaseLayout>
`);

  const outside = path.join(root, "out");
  const result = run(inventoryScript, [repo, outside]);
  assert.equal(result.status, 0, result.stderr);
  const inventory = JSON.parse(fs.readFileSync(path.join(outside, "inventory.json"), "utf8"));
  assert.equal(inventory.framework.id, "astro");
  assert.equal(inventory.framework.version, "^5.13.4");
  assert.equal(inventory.styling.id, "css");
  assert.equal(inventory.styling.customProperties, true);
  assert.deepEqual(inventory.routes.map((route) => route.path).sort(), ["/", "/sandbox/hero-tin"]);
  const byFile = Object.fromEntries(inventory.components.map((item) => [item.file, item.importCount]));
  assert.equal(byFile["src/components/Hero.astro"], 2);
  assert.equal(byFile["src/components/Nav.astro"], 1);
  assert.equal(byFile["src/layouts/BaseLayout.astro"], 2);
  assert.ok(inventory.tokens.color.some((token) => token.name === "--bg"));
  assert.ok(inventory.tokens.spacing.some((token) => token.name === "--nav-h"));
  assert.ok(inventory.tokens.radius.some((token) => token.value === "16px"));
  assert.ok(inventory.tokens.motion.some((token) => token.name === "prefers-reduced-motion"));
});

test("check-pdr rejects invented paths, avoid sources, and Design Atlas", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "inv-check-"));
  const inventory = {
    schemaVersion: 1,
    framework: { id: "astro", evidence: ["package.json"] },
    styling: { id: "css", evidence: ["src/styles/global.css"] },
    routes: [{ path: "/", file: "src/pages/index.astro", importCount: 0 }],
    components: [{ name: "Hero", file: "src/components/Hero.astro", importCount: 2 }],
    tokens: {
      color: [{ name: "--bg", value: "#0e0e10", file: "src/styles/global.css" }],
      type: [{ name: "--font-body", value: "Inter", file: "src/styles/global.css" }],
      spacing: [{ name: "--nav-h", value: "76px", file: "src/styles/global.css" }],
      radius: [{ name: "border-radius", value: "16px", file: "src/styles/global.css" }],
      motion: [{ name: "transition", value: "border-color 0.35s ease", file: "src/styles/global.css" }],
      utilities: {},
    },
  };
  const inventoryPath = path.join(root, "inventory.json");
  fs.writeFileSync(inventoryPath, JSON.stringify(inventory));
  const good = path.join(root, "PDR.md");
  fs.writeFileSync(good, `# PDR

## Token changes

| Token | Before | After | Files |
| --- | --- | --- | --- |
| color | \`--bg\` #0e0e10 | \`--bg\` #111 | \`src/styles/global.css\` |
| type | Inter | Inter | \`src/styles/global.css\` |
| spacing | 76px | 76px | \`src/styles/global.css\` |
| radius | 16px | 12px | \`src/styles/global.css\` |
| motion | 0.35s ease | 240ms | \`src/styles/global.css\` |

## Main screens

### \`/\` — \`src/pages/index.astro\`

Before: charcoal page.
After: tighter panels.

## Swap list

| Component | File | Imports | Change | Source |
| --- | --- | --- | --- | --- |
| Hero | \`src/components/Hero.astro\` | 2 | plus stroke | no strong match |
`);
  assert.equal(run(checkScript, [good, inventoryPath]).status, 0);

  fs.writeFileSync(good, fs.readFileSync(good, "utf8").replace("no strong match", "MotionSites (avoid)"));
  assert.equal(run(checkScript, [good, inventoryPath]).status, 1);

  fs.writeFileSync(good, fs.readFileSync(good, "utf8").replace("MotionSites (avoid)", "Design Atlas (demo-only)"));
  assert.equal(run(checkScript, [good, inventoryPath]).status, 1);

  const invented = fs.readFileSync(good, "utf8")
    .replace("Design Atlas (demo-only)", "no strong match")
    .replace("src/components/Hero.astro", "src/components/NotReal.astro");
  fs.writeFileSync(good, invented);
  assert.equal(run(checkScript, [good, inventoryPath]).status, 1);
});

test("worked examples pass check-pdr and sit outside the target repos", () => {
  const cases = [
    ["examples/cosine-site/PDR.md", "examples/cosine-site/inventory.json", "/Users/joewales/domain-recovery/Astro_Build", "astro"],
    ["examples/signal/PDR.md", "examples/signal/inventory.json", "/Users/joewales/signal", "next"],
  ];
  for (const [pdr, inventoryPath, repo, framework] of cases) {
    const pdrAbs = path.join(here, "..", pdr);
    const invAbs = path.join(here, "..", inventoryPath);
    assert.equal(fs.existsSync(pdrAbs), true, pdr);
    assert.equal(fs.existsSync(invAbs), true, inventoryPath);
    const inventory = JSON.parse(fs.readFileSync(invAbs, "utf8"));
    assert.equal(inventory.framework.id, framework);
    const checked = run(checkScript, [pdrAbs, invAbs, "--repo", repo]);
    assert.equal(checked.status, 0, checked.stderr);
  }
});
