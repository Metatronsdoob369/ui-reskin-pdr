#!/usr/bin/env bash
# web-extract.sh - Runtime DOM & CSS Surface Extractor for Web-Mode PDRs
# Captures live DOM/CSS telemetry without inventing source repository paths.
# Usage: ./scripts/web-extract.sh <target_url> [output_file]
set -euo pipefail

TARGET_URL="${1:-}"
OUT_FILE="${2:-}"

if [ -z "$TARGET_URL" ]; then
  echo "[!] Usage: $0 <https://target-url> [output_file]" >&2
  exit 1
fi

if [ -n "$OUT_FILE" ]; then
  exec > "$OUT_FILE"
fi

SKILL_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export NODE_PATH="${SKILL_DIR}/node_modules${NODE_PATH:+:$NODE_PATH}"

TMP_DOM="$(mktemp)"
TMP_CSS="$(mktemp)"
TMP_JS="$(mktemp)"
trap 'rm -f "$TMP_DOM" "$TMP_CSS" "$TMP_JS"' EXIT

# 1. Fetch rendered DOM (prefers Playwright/Chromium if installed, falls back to curl)
CAPTURE="curl"
if command -v node >/dev/null 2>&1 && node -e 'require.resolve("playwright")' >/dev/null 2>&1; then
  if node -e '
    const { chromium } = require("playwright");
    (async () => {
      const browser = await chromium.launch({ headless: true });
      const page = await browser.newPage();
      const scripts = new Set();
      page.on("response", r => { if (r.request().resourceType() === "script") scripts.add(r.url()); });
      await page.goto(process.argv[1], { waitUntil: "load", timeout: 30000 });
      await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
      const html = await page.content();
      const styles = await page.evaluate(() =>
        Array.from(document.styleSheets).flatMap(s => {
          try { return Array.from(s.cssRules).map(r => r.cssText); }
          catch { return []; }
        }).join("\n")
      );
      require("fs").writeFileSync(process.argv[2], html);
      require("fs").writeFileSync(process.argv[3], styles);
      require("fs").writeFileSync(process.argv[4], [...scripts].join("\n") + "\n");
      await browser.close();
    })().catch(() => process.exit(1));
  ' "$TARGET_URL" "$TMP_DOM" "$TMP_CSS" "$TMP_JS" 2>/dev/null; then
    CAPTURE="playwright"
  fi
fi
if [ "$CAPTURE" = "curl" ]; then
  curl -fsSL -A "Mozilla/5.0" "$TARGET_URL" > "$TMP_DOM"
fi

ORIGIN="$(printf '%s' "$TARGET_URL" | sed -E 's#(https?://[^/]+).*#\1#')"
URL_DIR="$(printf '%s' "$TARGET_URL" | sed -E 's#[?#].*##; s#/[^/]*$##')"
case "$URL_DIR" in
  http:/|https:/) URL_DIR="$ORIGIN" ;;
esac

resolve_url() {
  case "$1" in
    http*) printf '%s\n' "$1" ;;
    //*)   printf 'https:%s\n' "$1" ;;
    /*)    printf '%s%s\n' "$ORIGIN" "$1" ;;
    *)     printf '%s/%s\n' "$URL_DIR" "$1" ;;
  esac
}

# Harvest linked stylesheet URLs if TMP_CSS is empty
if [ ! -s "$TMP_CSS" ]; then
  { grep -oE 'href="[^"]+\.css[^"]*"' "$TMP_DOM" || true; } \
    | sed 's/href="//;s/"$//;s/&amp;/\&/g' | head -n 10 | while IFS= read -r css_href; do
      curl -fsSL "$(resolve_url "$css_href")" >> "$TMP_CSS" 2>/dev/null || true
    done
fi

# Script URLs for the source-map probe when Playwright did not record them
if [ ! -s "$TMP_JS" ]; then
  { grep -oE '<script[^>]+src="[^"]+"' "$TMP_DOM" || true; } \
    | sed -E 's/.*src="//;s/"$//;s/&amp;/\&/g' | head -n 40 | while IFS= read -r js_src; do
      resolve_url "$js_src"
    done > "$TMP_JS" || true
fi

printf '# WEB-MODE RUNTIME DOM & CSS SURFACE PAYLOAD\n'
printf 'Target URL: %s\n' "$TARGET_URL"
printf 'Extracted: %s\n' "$(date -u +"%Y-%m-%dT%H:%M:%SZ")"
printf 'Capture: %s\n' "$CAPTURE"
printf 'Constraint: Runtime DOM/CSS claims only. Do NOT invent source file paths in Section 4.\n\n'

printf '## 1. DOCUMENT METADATA & LANDMARK SHELL\n```html\n'
{ grep -oiE '<(title|meta[^>]+name="(description|theme-color)"[^>]*|header[^>]*|nav[^>]*|main[^>]*|aside[^>]*|footer[^>]*)>' "$TMP_DOM" || true; } | head -n 60 || true
printf '```\n\n'

printf '## 2. GLOBAL CSS CUSTOM PROPERTIES (:root / [data-theme])\n```css\n'
{ grep -ohE '\-\-[a-zA-Z0-9_-]+[[:space:]]*:[[:space:]]*[^;}]+' "$TMP_DOM" "$TMP_CSS" 2>/dev/null || true; } \
  | sort -u | head -n 100 || true
printf '```\n\n'

printf '## 3. DETECTED UTILITY & HASHED CLASS SIGNATURES\n```text\n'
printf '=== [A] Tailwind / Utility Class Samples ===\n'
{ grep -oE 'class="[^"]+"' "$TMP_DOM" || true; } \
  | tr ' "' '\n' | { grep -E '^(bg|text|border|shadow|rounded|backdrop|grid|flex)-' || true; } \
  | sort | uniq -c | sort -nr | head -n 40 || true

printf '\n=== [B] Scoped CSS Modules / CSS-in-JS Hashed Classes ===\n'
{ grep -oE 'class="[^"]+"' "$TMP_DOM" || true; } \
  | tr ' "' '\n' | { grep -E '(_[a-zA-Z0-9]{5,}|^css-[a-z0-9]+|^sc-[a-zA-Z0-9]+)' || true; } \
  | sort -u | head -n 40 || true
printf '```\n\n'

printf '## 4. RUNTIME FRICTION SURFACES (CANVAS, SVG & SHADOW DOM)\n```text\n'
printf 'Canvas Elements Count: %s\n' "$({ grep -oi '<canvas' "$TMP_DOM" || true; } | wc -l | tr -d ' ')"
printf 'Inline SVG Elements Count: %s\n' "$({ grep -oi '<svg' "$TMP_DOM" || true; } | wc -l | tr -d ' ')"
printf 'Hardcoded SVG Fill/Stroke Attributes:\n'
{ grep -oE '(fill|stroke)="#[0-9a-fA-F]{3,8}"' "$TMP_DOM" || true; } | sort | uniq -c | sort -nr | head -n 25 || true
printf 'Shadow DOM Indicators (attachShadow / shadowrootmode):\n'
{ grep -ohiE '(attachShadow|shadowrootmode|shadowRoot)' "$TMP_DOM" "$TMP_CSS" 2>/dev/null || true; } | sort | uniq -c | head -n 10 || true
printf '```\n'
printf '\n'

printf '## 5. SOURCE MAP PROBE\n```text\n'
if [ ! -s "$TMP_JS" ]; then
  printf 'No script URLs found.\n'
elif ! command -v node >/dev/null 2>&1; then
  printf 'Skipped: node is not installed.\n'
else
  node "${SKILL_DIR}/scripts/sourcemap-probe.mjs" "$TMP_JS" 2>&1 || printf 'Probe failed.\n'
fi
printf '```\n'
printf 'Any "recoverable" row means the original sources can be rebuilt. Follow references/recovered-mode.md before writing PDR section 4.\n'
