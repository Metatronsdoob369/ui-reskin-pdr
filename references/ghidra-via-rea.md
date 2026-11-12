# Ghidra through REA

Ghidra-the-engine, reached only through REA. GTheme (`scripts/gtheme.mjs`, pack section 5c) themes Ghidra-the-app and is a different path. Do not mix them. This skill does not vendor Ghidra, a JDK, or a headless launcher, and it does not add a Node native binding. Scripts here do not invoke `analyzeHeadless`. REA does that inside its own provider, when a caller has selected `ghidra`.

## When

1. Classify the target as a repo or as web (`SKILL.md`). A checkout plus a URL still takes file paths from the repo; the URL is runtime evidence.
2. Repo: run `./scripts/ui-pack.sh` first. Call this path only afterwards, and only for a native binary whose UI source the pack did not print.
3. Web: run `./scripts/web-extract.sh`, then sourcemap recover and `ui-pack.sh` when a map is recoverable. For Electron, an ASAR, or a packaged app, the REA JavaScript route in `references/recovered-mode.md` comes before Ghidra. Ghidra runs on natives that route leaves over.
4. Write the PDR last, from the pack, the runtime capture, and this evidence when it exists.

Skip this path when the pack or the recovered tree already explains the presentation surface.

## How to call REA

REA stays the long-lived MCP or CLI entry. With provider id `ghidra`, REA spawns Ghidra as its headless subprocess for `open_binary`. This skill never starts that subprocess itself.

Prefer the REA MCP server:

- `REA_ANALYSIS_PROVIDER=ghidra` in the server environment, or
- `open_binary` with `provider_id: "ghidra"`.

`open_binary` selects and validates the target. It does not wait for import. The first Ghidra-backed query starts import and auto-analysis. Budget a cold start on the order of minutes. REA's default provider startup deadline is 330000 ms. A large binary can need longer via `REA_GHIDRA_STARTUP_TIMEOUT_MS` on the REA server. A client can time out earlier than that deadline. This skill does not raise that deadline and does not install Ghidra.

A live evidence run waits until a binary is named and `rea doctor --provider ghidra --format json` is already healthy.

CLI fallback, where `rea` is already on `PATH`:

```bash
rea doctor --provider ghidra --format json
rea analyze /absolute/path/to/binary --provider ghidra --format json
```

`--json` selects the same format. This skill records `--format json`.

## Wrapper

From the skill root:

```bash
node scripts/ghidra-via-rea.mjs /absolute/path/to/binary --job <job>
node scripts/ghidra-via-rea.mjs /absolute/path/to/binary --job <job> --from-json /abs/rea-overview.json
```

`<job>` is one path segment: letters, digits, `.`, `_`, `-`. The script writes `<skill>/workspace/<job>/ghidra-evidence.json` unless `--workspace` names another directory. `workspace/` is gitignored. The file is never written inside the target app's git repository, or inside the binary's own directory.

The script runs `rea doctor --provider ghidra --format json` first. A missing `rea`, a non-zero doctor status, a report that is not `healthy`, or a Ghidra inspection with `available: false` exits non-zero and writes nothing. It then runs `rea analyze` with `--provider ghidra --format json`, or reads `--from-json` when that file is an MCP or CLI result already in hand, so a minute-scale import is not repeated.

The evidence file stores provenance `ghidra`, the binary path, a sha256, and a short overview: image base, segment bounds, and procedure and string counts. It drops decompiler text and fields that carry source paths. `section_4_paths` is always an empty array.

## PDR

Section 1 may say the native image was inspected with provenance `ghidra` and point at the evidence file. Section 4 paths come from the pack payload or from `PROVENANCE.tsv`. A string or a function listing inside the binary is not one of those paths. See `examples/ghidra-via-rea/NOTE.md`.
