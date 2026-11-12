# Worked note: Ghidra evidence cites PDR section 1 only

Shape example. This is not a live Ghidra run, and the sha256 below is a placeholder. A live capture waits until a binary is named and `rea doctor --provider ghidra --format json` is healthy. The wrapper that writes the real file is `scripts/ghidra-via-rea.mjs`. It stores the same fields and leaves `section_4_paths` empty.

## Evidence

`workspace/native-chrome/ghidra-evidence.json` (gitignored; the body is shown here so the citation has a source):

```json
{
  "schema": "ui-reskin-pdr.ghidra-evidence.v1",
  "provenance": "ghidra",
  "via": "rea",
  "entry": "cli",
  "binary": "/abs/targets/native-chrome",
  "binary_sha256": "0000000000000000000000000000000000000000000000000000000000000000",
  "provider_id": "ghidra",
  "selection": {
    "provider_id": "ghidra",
    "preferred": "MCP open_binary with provider_id ghidra, or REA_ANALYSIS_PROVIDER=ghidra",
    "used": "rea analyze --provider ghidra --format json"
  },
  "section_4_paths": [],
  "overview": {
    "document_name": "native-chrome",
    "image_base": "0x100000000",
    "segment_count": 2,
    "procedure_count": 40,
    "string_count": 12,
    "segments": [
      {
        "name": "__TEXT",
        "start": "0x100000000",
        "end": "0x100001000",
        "length": 4096,
        "image_base": "0x100000000",
        "address_space": "ram"
      }
    ]
  },
  "dropped": ["pseudocode", "source_path"],
  "limitations": [
    "Native evidence describes the binary. It is not a source tree.",
    "PDR section 4 paths must come from ui-pack.sh or recovered source. Do not invent them from decompile text or from this file."
  ]
}
```

`dropped` records that the REA payload contained decompiler text and a source-path field. Those values are not copied. A string such as `src/components/Button.tsx` inside that text is not a file this skill recovered.

## PDR section 1

This is the only place the evidence is cited.

```markdown
## 1. Repository Reconnaissance & Surface Audit

The presentation surface is the packed web tree. One native helper, `/abs/targets/native-chrome`, was inspected through REA. Provenance for that image is `ghidra` (`workspace/native-chrome/ghidra-evidence.json`: image base `0x100000000`, 2 segments, 40 procedures, 12 strings). The file describes the native image. It adds no component paths.

Stack and token injection for the UI come from the pack and the runtime capture. Those claims stay `runtime` or `recovered source`.
```

## PDR section 4

No paths from the Ghidra evidence. `section_4_paths` is `[]`. Decompiler text is not a source file. Section 4 names only paths printed by `ui-pack.sh` or listed in `PROVENANCE.tsv`.
