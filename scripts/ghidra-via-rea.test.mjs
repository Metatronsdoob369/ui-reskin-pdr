import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const script = path.join(here, "ghidra-via-rea.mjs");

function run(args) {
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

function writeRea(dir, { doctor, doctorExit = 0, analyze, analyzeExit = 0, logName = "calls.log" }) {
  const doctorFile = path.join(dir, "doctor.json");
  const analyzeFile = path.join(dir, "analyze.json");
  const logFile = path.join(dir, logName);
  write(doctorFile, doctor);
  if (analyze !== undefined) write(analyzeFile, analyze);
  const rea = path.join(dir, "rea");
  write(rea, `#!/usr/bin/env node
import fs from "node:fs";
const args = process.argv.slice(2);
fs.appendFileSync(${JSON.stringify(logFile)}, args.join(" ") + "\\n");
if (args[0] === "doctor") {
  process.stdout.write(fs.readFileSync(${JSON.stringify(doctorFile)}, "utf8"));
  process.exit(${doctorExit});
}
if (args[0] === "analyze") {
  const provider = args.indexOf("--provider");
  const format = args.indexOf("--format");
  if (provider < 0 || args[provider + 1] !== "ghidra" || format < 0 || args[format + 1] !== "json") {
    console.error("missing ghidra json flags");
    process.exit(4);
  }
  process.stdout.write(fs.readFileSync(${JSON.stringify(analyzeFile)}, "utf8"));
  process.exit(${analyzeExit});
}
console.error("unexpected " + args.join(" "));
process.exit(5);
`);
  fs.chmodSync(rea, 0o755);
  return { rea, logFile };
}

function healthyDoctor() {
  return JSON.stringify({ healthy: true, scope_checks: [] });
}

function tempTree() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ghidra-via-rea-"));
  const binary = path.join(root, "dist", "native-chrome");
  write(binary, "not a real image");
  const workspace = path.join(root, "out");
  return { root, binary, workspace };
}

test("wrapper does not launch Ghidra itself", () => {
  const source = fs.readFileSync(script, "utf8");
  assert.doesNotMatch(source, /analyzeHeadless/);
  assert.doesNotMatch(source, /GHIDRA_INSTALL_DIR/);
  assert.doesNotMatch(source, /spawnSync\(\s*["']java["']/);
  assert.match(source, /ghidra-evidence\.json/);
  assert.match(source, /workspace/);
});

test("missing rea exits non-zero and writes nothing", () => {
  const { binary, workspace } = tempTree();
  const result = run([
    binary,
    "--job", "native-chrome",
    "--workspace", workspace,
    "--rea", path.join(workspace, "no-such-rea"),
  ]);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /ghidra provider is missing/);
  assert.equal(fs.existsSync(path.join(workspace, "native-chrome", "ghidra-evidence.json")), false);
});

test("unhealthy ghidra provider exits non-zero and writes nothing", () => {
  const { root, binary, workspace } = tempTree();
  const { rea, logFile } = writeRea(path.join(root, "bin"), {
    doctor: JSON.stringify({
      healthy: false,
      scope_checks: [{ name: "ghidra-install", ok: false, classification: "missing_dependency", detail: "install absent" }],
    }),
    doctorExit: 1,
    analyze: "{}",
  });
  const result = run([binary, "--job", "native-chrome", "--workspace", workspace, "--rea", rea]);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /ghidra provider is missing or not ready/);
  assert.equal(fs.existsSync(path.join(workspace, "native-chrome", "ghidra-evidence.json")), false);
  const calls = fs.readFileSync(logFile, "utf8");
  assert.match(calls, /^doctor /);
  assert.doesNotMatch(calls, /^analyze /m);
});

test("provider inspection available false exits non-zero even when healthy is true", () => {
  const { root, binary, workspace } = tempTree();
  const { rea } = writeRea(path.join(root, "bin"), {
    doctor: JSON.stringify({
      healthy: true,
      providerInspections: [{ provider_id: "ghidra", available: false }],
    }),
    analyze: "{}",
  });
  const result = run([binary, "--job", "native-chrome", "--workspace", workspace, "--rea", rea]);
  assert.notEqual(result.status, 0);
  assert.equal(fs.existsSync(path.join(workspace, "native-chrome", "ghidra-evidence.json")), false);
});

test("analyze overview is projected and decompile text is dropped", () => {
  const { root, binary, workspace } = tempTree();
  const { rea, logFile } = writeRea(path.join(root, "bin"), {
    doctor: healthyDoctor(),
    analyze: JSON.stringify({
      normalized_result: {
        document: "/tmp/not-the-binary",
        image_base: "0x100000000",
        procedure_count: 40,
        string_count: 12,
        segment_count: 2,
        inventory_coverage: { status: "provider" },
        segments: [
          {
            name: "__TEXT",
            start: "0x100000000",
            end: "0x100001000",
            length: 4096,
            image_base: "0x100000000",
            address_space: "ram",
            pseudocode: "int main(){ return src/components/Button.tsx; }",
          },
        ],
        pseudocode: "void render() { /* src/components/Button.tsx */ }",
        source_path: "src/ui/Panel.java",
      },
    }),
  });
  const result = run([binary, "--job", "native-chrome", "--workspace", workspace, "--rea", rea]);
  assert.equal(result.status, 0, result.stderr);
  const dest = path.join(workspace, "native-chrome", "ghidra-evidence.json");
  assert.match(result.stdout, new RegExp(dest.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  const evidence = JSON.parse(fs.readFileSync(dest, "utf8"));
  assert.equal(evidence.schema, "ui-reskin-pdr.ghidra-evidence.v1");
  assert.equal(evidence.provenance, "ghidra");
  assert.equal(evidence.via, "rea");
  assert.equal(evidence.provider_id, "ghidra");
  assert.equal(evidence.binary, path.resolve(binary));
  assert.match(evidence.binary_sha256, /^[a-f0-9]{64}$/);
  assert.deepEqual(evidence.section_4_paths, []);
  assert.equal(evidence.overview.image_base, "0x100000000");
  assert.equal(evidence.overview.procedure_count, 40);
  assert.equal(evidence.overview.string_count, 12);
  assert.equal(evidence.overview.segment_count, 2);
  assert.equal(evidence.overview.segments[0].name, "__TEXT");
  assert.equal(evidence.overview.segments[0].pseudocode, undefined);
  assert.equal(evidence.overview.document_name, undefined);
  assert.ok(evidence.dropped.includes("pseudocode"));
  assert.ok(evidence.dropped.includes("source_path"));
  const raw = fs.readFileSync(dest, "utf8");
  assert.doesNotMatch(raw, /Button\.tsx/);
  assert.doesNotMatch(raw, /Panel\.java/);
  assert.doesNotMatch(raw, /int main/);
  const calls = fs.readFileSync(logFile, "utf8");
  assert.match(calls, /analyze .+ --provider ghidra --format json/);
});

test("from-json projects an MCP result without a second analyze", () => {
  const { root, binary, workspace } = tempTree();
  const captured = path.join(root, "mcp.json");
  write(captured, JSON.stringify({
    result: {
      normalized_result: {
        image_base: "0x1000",
        procedure_count: 3,
        string_count: 1,
        segment_count: 1,
      },
    },
  }));
  const { rea, logFile } = writeRea(path.join(root, "bin"), {
    doctor: healthyDoctor(),
    analyze: "{}",
    analyzeExit: 9,
  });
  const result = run([
    binary,
    "--job", "from-mcp",
    "--workspace", workspace,
    "--rea", rea,
    "--from-json", captured,
  ]);
  assert.equal(result.status, 0, result.stderr);
  const evidence = JSON.parse(fs.readFileSync(path.join(workspace, "from-mcp", "ghidra-evidence.json"), "utf8"));
  assert.equal(evidence.entry, "mcp-json");
  assert.equal(evidence.overview.image_base, "0x1000");
  assert.equal(evidence.overview.procedure_count, 3);
  const calls = fs.readFileSync(logFile, "utf8");
  assert.doesNotMatch(calls, /^analyze /m);
});

test("refuses to write evidence inside the target repo", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ghidra-target-"));
  const repo = path.join(root, "app");
  const binary = path.join(repo, "helper");
  write(binary, "image");
  git(repo, ["init", "-b", "main"]);
  git(repo, ["add", "-A"]);
  git(repo, ["-c", "user.email=ghidra@example.com", "-c", "user.name=ghidra", "commit", "-m", "init"]);
  const marker = path.join(root, "called");
  const rea = path.join(root, "rea");
  write(rea, `#!/usr/bin/env node
import fs from "node:fs";
fs.writeFileSync(${JSON.stringify(marker)}, "called");
process.exit(0);
`);
  fs.chmodSync(rea, 0o755);
  const inside = path.join(repo, "workspace");
  const result = run([binary, "--job", "native-chrome", "--workspace", inside, "--rea", rea]);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /target repo/);
  assert.equal(fs.existsSync(path.join(inside, "native-chrome", "ghidra-evidence.json")), false);
  assert.equal(fs.existsSync(marker), false);
});

test("rejects a job name that escapes the workspace segment", () => {
  const { binary, workspace } = tempTree();
  const result = run([binary, "--job", "../escape", "--workspace", workspace, "--rea", "rea"]);
  assert.notEqual(result.status, 0);
  assert.equal(fs.existsSync(path.join(workspace, "..", "escape", "ghidra-evidence.json")), false);
});
