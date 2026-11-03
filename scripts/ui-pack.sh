#!/usr/bin/env bash
# ui-pack.sh - End-to-End UI Surface Extractor + PDR Prompt Bundler (Zero-Escape Hardened)
# Usage: ./ui-pack.sh [target_repo_dir | git_url] [optional_output_file]
# A git URL is shallow-cloned to a temp dir and removed on exit. Set UI_PACK_REF to pick a branch or tag.
# The system prompt is references/pdr-system-prompt.md. Do not paste a second copy here.
set -euo pipefail

TARGET_DIR="${1:-.}"
SOURCE_URL=""
OUT_FILE="${2:-}"
COMPONENT_LINE_BUDGET=1600
CONFIG_LINE_BUDGET=1200
STYLE_LINE_BUDGET=1600
GTHEME_LINE_BUDGET=2500

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROMPT_FILE="${SCRIPT_DIR}/../references/pdr-system-prompt.md"

WORK="$(mktemp -d "${TMPDIR:-/tmp}/ui-pack.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT

case "$TARGET_DIR" in
  http://*|https://*|ssh://*|git://*|git@*:*)
    SOURCE_URL="$TARGET_DIR"
    repo_name="$(basename "${SOURCE_URL%/}" .git)"
    repo_name="${repo_name##*:}"
    [ -n "$repo_name" ] || repo_name="repo"
    TARGET_DIR="$WORK/clone/$repo_name"
    echo "[*] Shallow-cloning ${SOURCE_URL}${UI_PACK_REF:+ at $UI_PACK_REF}" >&2
    # Symlinks are checked out as plain files so a hostile repo cannot point the packer at files outside the clone.
    if ! GIT_TERMINAL_PROMPT=0 GIT_LFS_SKIP_SMUDGE=1 git -c core.symlinks=false -c advice.detachedHead=false clone \
        --depth 1 --single-branch --no-tags --quiet \
        ${UI_PACK_REF:+--branch "$UI_PACK_REF"} "$SOURCE_URL" "$TARGET_DIR"; then
      echo "[!] Error: could not clone '$SOURCE_URL'. Check the URL, the ref, and your access." >&2
      exit 1
    fi
    ;;
esac

if [ ! -d "$TARGET_DIR" ]; then
  echo "[!] Error: Directory '$TARGET_DIR' not found." >&2
  exit 1
fi

if [ ! -f "$PROMPT_FILE" ]; then
  echo "[!] Error: System prompt not found at '$PROMPT_FILE'." >&2
  exit 1
fi

# Resolve a relative output path before entering the target repo.
if [ -n "$OUT_FILE" ]; then
  case "$OUT_FILE" in
    /*) ;;
    *) OUT_FILE="$(pwd)/${OUT_FILE}" ;;
  esac
fi

cd "$TARGET_DIR"

if [ -n "$OUT_FILE" ]; then
  exec > "$OUT_FILE"
fi

# Canonical prune set for find (unescaped array expansion everywhere)
PRUNE_DIRS=(
  -name ".git" -o -name "node_modules" -o -name "dist" -o -name "build"
  -o -name ".next" -o -name ".nuxt" -o -name ".svelte-kit" -o -name "coverage"
  -o -name ".turbo" -o -name ".cache" -o -name "vendor" -o -name "__pycache__"
  -o -name ".venv" -o -name "target" -o -name "out" -o -name "storybook-static"
  -o -name ".output" -o -name ".vercel" -o -name ".netlify" -o -path "*/public/build"
  -o -name "3rdparty" -o -name "third_party" -o -name "third-party" -o -name "ThirdParty"
  -o -name "bower_components" -o -name "jspm_packages" -o -name ".yarn" -o -name ".pnpm-store"
)

# Matching prune set for grep telemetry
GREP_PRUNE=(
  --exclude-dir=.git --exclude-dir=node_modules --exclude-dir=dist --exclude-dir=build
  --exclude-dir=.next --exclude-dir=.nuxt --exclude-dir=.svelte-kit --exclude-dir=coverage
  --exclude-dir=.turbo --exclude-dir=.cache --exclude-dir=vendor --exclude-dir=__pycache__
  --exclude-dir=.venv --exclude-dir=target --exclude-dir=out --exclude-dir=storybook-static
  --exclude-dir=.output --exclude-dir=.vercel --exclude-dir=.netlify
  --exclude-dir=3rdparty --exclude-dir=third_party --exclude-dir=third-party --exclude-dir=ThirdParty
  --exclude-dir=bower_components --exclude-dir=jspm_packages --exclude-dir=.yarn --exclude-dir=.pnpm-store
)

# Patterns that start with "-" must be passed with -e or grep treats them as flags.
TOKEN_DEF_PATTERN='--[a-zA-Z0-9_-]+[[:space:]]*:'

# Deduplication tracker (POSIX / Bash 3.2+ safe)
EMITTED_FILES="|"

already_emitted() {
  case "$EMITTED_FILES" in
    *"|$1|"*) return 0 ;;
    *) EMITTED_FILES="${EMITTED_FILES}$1|"; return 1 ;;
  esac
}

grep_to() {
  local dest="$1"
  shift
  { grep -rnE "$@" . 2>/dev/null || true; } > "$dest" || true
}

line_cost() {
  local n
  n="$(wc -l < "$1" | tr -d '[:space:]')"
  [ -n "$n" ] || n=0
  if [ "$n" -gt 450 ]; then
    n=450
  fi
  if [ "$n" -lt 1 ]; then
    n=1
  fi
  printf '%s\n' "$n"
}

# Shallow paths first: the app's own configs and stylesheets sit nearer the root than vendored copies.
by_depth() {
  awk -F/ '{ print NF "\t" $0 }' | sort -t "$(printf '\t')" -k1,1n -k2,2 | cut -f2-
}

# Emits files from a list until REMAINING lines are spent, then lists the rest by path.
emit_budgeted() {
  local label="$1" list="$2" path cost omitted=0
  while IFS= read -r path; do
    path="${path#./}"
    [ -n "$path" ] || continue
    case "$EMITTED_FILES" in
      *"|${path}|"*) continue ;;
    esac
    cost="$(line_cost "$path")"
    if [ "$REMAINING" -ge "$cost" ]; then
      emit_file "$path"
      REMAINING=$((REMAINING - cost))
    else
      omitted=$((omitted + 1))
      if [ "$omitted" -le 200 ]; then
        printf 'OMITTED (%s budget): `%s`\n' "$label" "$path"
      fi
    fi
  done < "$list"
  if [ "$omitted" -gt 200 ]; then
    echo "OMITTED ${omitted} files past the ${label} budget. 200 paths shown."
  fi
  if [ "$omitted" -gt 0 ]; then
    echo ""
  fi
}

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

emit_file() {
  local f="${1#./}"
  already_emitted "$f" && return 0

  local ext="${f##*.}"
  [ "$ext" = "$f" ] && ext="txt"
  printf '### FILE: `%s`\n```%s\n' "$f" "$ext"
  awk '
    NR > 400 { print "// ... [TRUNCATED AFTER 400 LINES]"; exit }
    length($0) > 400 { print substr($0, 1, 400) " /* ... [INLINE DATA TRUNCATED] */"; next }
    { print }
  ' "$1"
  printf '```\n\n'
}

emit_ui_component() {
  local f="${1#./}"
  already_emitted "$f" && return 0

  local ext="${f##*.}"
  printf '### COMPONENT: `%s`\n```%s\n' "$f" "$ext"
  awk '
    NR > 450 { print "// ... [COMPONENT TRUNCATED AFTER 450 LINES]"; exit }
    length($0) > 400 { print substr($0, 1, 400) " /* ... [INLINE SVG/DATA TRUNCATED] */"; next }

    # Fold multi-line hook bodies cleanly by counting braces from the signature line
    skip == 0 && /^[[:space:]]*(useEffect|useLayoutEffect|useCallback|useMemo)\(/ {
      line = $0
      n_open = gsub(/\{/, "{", line)
      n_close = gsub(/\}/, "}", line)
      depth = n_open - n_close
      if (depth > 0) {
        print $0 " /* ... [HOOK BODY FOLDED FOR UI AUDIT] */ });"
        skip = 1
        next
      }
    }
    skip == 1 {
      line = $0
      n_open = gsub(/\{/, "{", line)
      n_close = gsub(/\}/, "}", line)
      depth += (n_open - n_close)
      if (depth <= 0) { skip = 0 }
      next
    }
    { print }
  ' "$1"
  printf '```\n\n'
}

# ---------------------------------------------------------------------------
# 0. SYSTEM PROMPT
# ---------------------------------------------------------------------------
cat "$PROMPT_FILE"
printf '%s\n' '---' '# REPOSITORY PAYLOAD'

echo "Generated: $(date -u +"%Y-%m-%dT%H:%M:%SZ")"
echo "Repository Root: $(basename "$(pwd)")"
if [ -n "$SOURCE_URL" ]; then
  echo "Source: ${SOURCE_URL}${UI_PACK_REF:+ @ $UI_PACK_REF} (shallow clone, commit $(git rev-parse --short HEAD 2>/dev/null || echo unknown))"
fi
echo ""

# ---------------------------------------------------------------------------
# 1. PRODUCT & BRAND CONTEXT
# ---------------------------------------------------------------------------
echo "## 1. PRODUCT & BRAND CONTEXT (README & MANIFESTS)"
while IFS= read -r file; do
  [ -n "$file" ] && emit_file "$file"
done < <(
  find . -maxdepth 3 \( "${PRUNE_DIRS[@]}" \) -prune -o -type f \
    \( -iname "README*" -o -name "manifest.json" -o -name "site.webmanifest" \
       -o -name "package.json" \) -print 2>/dev/null | sort -u | head -n 40
)

# ---------------------------------------------------------------------------
# 2. AUTOMATED PRESENTATION COUPLING & STYLE-DEBT TELEMETRY
# ---------------------------------------------------------------------------
grep_to "$WORK/debt-a.txt" \
  --include="*.tsx" --include="*.jsx" --include="*.vue" --include="*.svelte" --include="*.astro" \
  "${GREP_PRUNE[@]}" \
  -e 'style[[:space:]]*=[[:space:]]*\{'

grep_to "$WORK/debt-b.txt" \
  --include="*.tsx" --include="*.jsx" --include="*.vue" --include="*.svelte" --include="*.css" --include="*.scss" \
  "${GREP_PRUNE[@]}" \
  -e '#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\('

grep_to "$WORK/debt-c.txt" \
  --include="*.tsx" --include="*.jsx" --include="*.vue" --include="*.svelte" \
  "${GREP_PRUNE[@]}" \
  -e '(bg|text|border|shadow|rounded|w|h|p|m|gap|space)-\[[^]]+\]'

grep_to "$WORK/tokens.txt" \
  --include="*.css" --include="*.scss" --include="*.tsx" --include="*.jsx" \
  "${GREP_PRUNE[@]}" \
  -e "$TOKEN_DEF_PATTERN"

grep_to "$WORK/debt-java.txt" \
  --include="*.java" --include="*.kt" \
  "${GREP_PRUNE[@]}" \
  -e 'new (java\.awt\.)?Color\(|Color\.(RED|GREEN|BLUE|BLACK|WHITE|GRAY|LIGHT_GRAY|DARK_GRAY|YELLOW|ORANGE|PINK|CYAN|MAGENTA|red|green|blue|black|white|gray|yellow|orange|pink|cyan|magenta)\b'

echo "## 2. AUTOMATED PRESENTATION COUPLING & STYLE-DEBT TELEMETRY"
echo '```text'

echo "=== [A] INLINE STYLE HOTSPOTS (style={{...}} / style={...}) ==="
head -n 60 "$WORK/debt-a.txt" || true

echo ""
echo "=== [B] HARDCODED HEX/RGB/HSL LITERALS (top files by count) ==="
awk -F: 'NF>1 {print $1}' "$WORK/debt-b.txt" | sort | uniq -c | sort -nr | head -n 25 || true

echo ""
echo "=== [C] ARBITRARY TAILWIND / CSS VALUE COUPLING ==="
head -n 50 "$WORK/debt-c.txt" || true

echo ""
echo "=== [D] CSS CUSTOM PROPERTY DEFINITIONS (token surface) ==="
head -n 80 "$WORK/tokens.txt" || true

echo ""
echo "=== [E] JAVA AWT/SWING HARDCODED COLORS (new Color(...) / Color.CONSTANT, top non-test files by count) ==="
awk -F: 'NF>1 && $1 !~ /\/(test|test\.slow|testFixtures|integrationTest)\// {print $1}' "$WORK/debt-java.txt" | sort | uniq -c | sort -nr | head -n 25 || true

echo '```'
echo ""

# Style-debt score is the sum of A, B, and C hits per file. D is the token surface, not debt.
awk -F: '
  NF > 1 {
    p = $1
    sub(/^\.\//, "", p)
    c[p]++
  }
  END {
    for (p in c) print c[p] "\t" p
  }
' "$WORK/debt-a.txt" "$WORK/debt-b.txt" "$WORK/debt-c.txt" > "$WORK/scores.tsv"

# ---------------------------------------------------------------------------
# 3. REPOSITORY DIRECTORY TREE (pruned, higher limit)
# ---------------------------------------------------------------------------
echo "## 3. REPOSITORY DIRECTORY TREE"
echo '```text'
find . \( "${PRUNE_DIRS[@]}" \) -prune -o -print 2>/dev/null \
  | sed -e 's;[^/]*/;|____;g;s;____|; |;g' \
  | head -n 800 || true
echo '```'
echo ""

# ---------------------------------------------------------------------------
# 4. PACKAGE MANIFEST, BUILD & THEME CONFIGURATIONS
# ---------------------------------------------------------------------------
echo "## 4. PACKAGE MANIFEST & THEME CONFIGURATIONS"
echo "Files are inlined shallowest path first until ${CONFIG_LINE_BUDGET} lines. Later files are listed by path only."
echo ""
find . \( "${PRUNE_DIRS[@]}" \) -prune -o -type f \
  \( -name "package.json" -o -name "components.json" \
     -o -name "tailwind.config.*" -o -name "postcss.config.*" \
     -o -name "vite.config.*" -o -name "next.config.*" \
     -o -name "astro.config.*" -o -name "svelte.config.*" \
     -o -name "tsconfig.json" -o -name "theme.*" -o -name "tokens.*" \
     -o -name "colors.*" -o -name "design-tokens.*" \) \
  -print 2>/dev/null | sed 's|^\./||' | sort -u | by_depth > "$WORK/configs.txt"
REMAINING=$CONFIG_LINE_BUDGET
emit_budgeted "config" "$WORK/configs.txt"

# ---------------------------------------------------------------------------
# 5. GLOBAL STYLESHEETS, DESIGN TOKENS & HTML SHELLS
# ---------------------------------------------------------------------------
echo "## 5. GLOBAL STYLESHEETS & HTML SHELLS"
echo "Sections 5 and 5b share ${STYLE_LINE_BUDGET} lines, shallowest path first. Later files are listed by path only."
echo ""
find . \( "${PRUNE_DIRS[@]}" \) -prune -o -type f \
  \( -name "*.css" -o -name "*.scss" -o -name "*.sass" -o -name "*.less" \
     -o -name "index.html" -o -name "app.html" -o -name "+layout.svelte" \
     -o -name "layout.tsx" -o -name "layout.jsx" \) \
  ! -name "*.min.css" -print 2>/dev/null | sed 's|^\./||' | sort -u | by_depth > "$WORK/styles.txt"
REMAINING=$STYLE_LINE_BUDGET
emit_budgeted "stylesheet" "$WORK/styles.txt"

# ---------------------------------------------------------------------------
# 5b. EXPLICIT DESIGN TOKEN / THEME HARVEST
# ---------------------------------------------------------------------------
echo "## 5b. DESIGN TOKEN & THEME SURFACE HARVEST"
find . \( "${PRUNE_DIRS[@]}" \) -prune -o -type f \
  \( -iname "*theme*.ts" -o -iname "*theme*.tsx" -o -iname "*theme*.js" \
     -o -iname "*token*.ts" -o -iname "*token*.js" -o -iname "*colors*.ts" \
     -o -iname "*colors*.js" -o -iname "*palette*.ts" -o -iname "*variables*.css" \) \
  ! -name "*.d.ts" -print 2>/dev/null | sed 's|^\./||' | sort -u | by_depth > "$WORK/token-files.txt"
emit_budgeted "stylesheet" "$WORK/token-files.txt"

# ---------------------------------------------------------------------------
# 5c. GTHEME KEY CATALOG (Ghidra-style Java/Swing *.theme.properties)
# ---------------------------------------------------------------------------
find . \( "${PRUNE_DIRS[@]}" \) -prune -o -type f -name "*.theme.properties" -print 2>/dev/null \
  | head -n 1 > "$WORK/gtheme.txt" || true
if [ -s "$WORK/gtheme.txt" ]; then
  echo "## 5c. GTHEME KEY CATALOG"
  echo "Every id a theme file can set, with its default and dark default. Ids not listed here have no effect. Validate a theme with: node scripts/gtheme.mjs lint <repo> <file.theme>"
  echo '```text'
  if command -v node >/dev/null 2>&1; then
    node "${SCRIPT_DIR}/gtheme.mjs" catalog . > "$WORK/gtheme-catalog.txt" 2>&1 || true
    head -n "$GTHEME_LINE_BUDGET" "$WORK/gtheme-catalog.txt" || true
    catalog_lines="$(wc -l < "$WORK/gtheme-catalog.txt" | tr -d ' ')"
    if [ "$catalog_lines" -gt "$GTHEME_LINE_BUDGET" ]; then
      echo "... catalog has ${catalog_lines} lines. ${GTHEME_LINE_BUDGET} shown."
    fi
  else
    echo "Skipped: node is not installed."
  fi
  echo '```'
  echo ""
fi

# ---------------------------------------------------------------------------
# 6. PRESENTATION LAYER: VIEWS, LAYOUTS & UI COMPONENTS
# ---------------------------------------------------------------------------
find . \( "${PRUNE_DIRS[@]}" \) -prune -o -type f \
  \( -name "*.tsx" -o -name "*.jsx" -o -name "*.vue" -o -name "*.svelte" -o -name "*.astro" \) \
  ! -name "*.test.*" ! -name "*.spec.*" ! -name "*.stories.*" ! -name "*.d.ts" \
  ! -path "*/api/*" ! -path "*/server/*" ! -path "*/services/*" \
  ! -path "*/utils/*" ! -path "*/hooks/*" \
  ! -path "*/store/*" ! -path "*/state/*" ! -path "*/migrations/*" \
  ! -path "*/prisma/*" ! -path "*/__tests__/*" \
  -print 2>/dev/null | sed 's|^\./||' | sort -u > "$WORK/components.txt"

awk -F '\t' '
  NR == FNR { score[$2] = $1; next }
  {
    s = ($0 in score) ? score[$0] : 0
    print s "\t" $0
  }
' "$WORK/scores.tsv" "$WORK/components.txt" \
  | sort -t "$(printf '\t')" -k1,1nr -k2,2 > "$WORK/ranked.tsv"

echo "## 6. PRESENTATION LAYER & COMPONENT STRUCTURE"
echo "Inlined component bodies are ranked by style-debt (section 2A inline styles, 2B color literals, 2C arbitrary values) and stop at ${COMPONENT_LINE_BUDGET} lines. Later files are listed by path only."
echo ""

remaining=$COMPONENT_LINE_BUDGET
omitted=0
while IFS="$(printf '\t')" read -r score path; do
  [ -n "${path:-}" ] || continue
  [ -f "$path" ] || continue
  case "$EMITTED_FILES" in
    *"|${path}|"*) continue ;;
  esac
  cost="$(line_cost "$path")"
  if [ "$remaining" -ge "$cost" ]; then
    emit_ui_component "$path"
    remaining=$((remaining - cost))
  else
    omitted=$((omitted + 1))
    if [ "$omitted" -le 400 ]; then
      printf 'OMITTED (style-debt %s): `%s`\n' "$score" "$path"
    fi
  fi
done < "$WORK/ranked.tsv"
if [ "$omitted" -gt 400 ]; then
  echo "OMITTED ${omitted} components past the line budget. 400 paths shown."
fi
echo ""

# ---------------------------------------------------------------------------
# 7. STATIC BRAND ASSETS & FONT INVENTORY
# ---------------------------------------------------------------------------
echo "## 7. STATIC ASSET & FONT MANIFEST"
echo '```text'
find . \( "${PRUNE_DIRS[@]}" \) -prune -o -type f \
  \( -name "*.svg" -o -name "*.png" -o -name "*.webp" -o -name "*.ico" \
     -o -name "*.woff" -o -name "*.woff2" -o -name "*.ttf" -o -name "*.otf" \
     -o -name "*.jpg" -o -name "*.jpeg" -o -name "*.gif" \) \
  -print 2>/dev/null | sed 's|^./||' | sort -u > "$WORK/assets.txt"
head -n 600 "$WORK/assets.txt" || true
asset_count="$(wc -l < "$WORK/assets.txt" | tr -d ' ')"
if [ "$asset_count" -gt 600 ]; then
  echo "... ${asset_count} assets in total. 600 paths shown."
fi
echo '```'
echo ""

# ---------------------------------------------------------------------------
# 8. INJECTION VECTOR HINTS (lightweight, deterministic)
# ---------------------------------------------------------------------------
grep_to "$WORK/tw-import.txt" \
  --include="*.css" --include="*.scss" \
  "${GREP_PRUNE[@]}" \
  -e '@import[[:space:]]*["'\'']tailwindcss'

grep_to "$WORK/tw-theme.txt" \
  --include="*.css" --include="*.scss" \
  "${GREP_PRUNE[@]}" \
  -e '@theme'

grep_to "$WORK/tw-vite.txt" \
  --include="vite.config.*" --include="postcss.config.*" \
  "${GREP_PRUNE[@]}" \
  -e '@tailwindcss/vite'

echo "## 8. INJECTION VECTOR HINTS"
echo '```text'
echo "Tailwind config (tailwind.config.*):"
find . \( "${PRUNE_DIRS[@]}" \) -prune -o -name "tailwind.config.*" -print 2>/dev/null \
  | head -n 5 > "$WORK/tw-config.txt" || true
cat "$WORK/tw-config.txt"
echo ""
echo "Tailwind v4 stylesheet import (@import \"tailwindcss\"):"
head -n 10 "$WORK/tw-import.txt" || true
echo ""
echo "Tailwind v4 @theme blocks:"
head -n 20 "$WORK/tw-theme.txt" || true
echo ""
echo "Tailwind v4 Vite plugin (@tailwindcss/vite):"
head -n 10 "$WORK/tw-vite.txt" || true
echo ""
echo "CSS custom property definitions:"
awk 'END { print "  " NR " definitions" }' "$WORK/tokens.txt"
echo ""
echo "Swing look-and-feel dependency (FlatLaf in a build file):"
{ grep -rlE "${GREP_PRUNE[@]}" --include="build.gradle" --include="build.gradle.kts" --include="pom.xml" \
    -e 'com\.formdev[:.]flatlaf' . 2>/dev/null || true; } | head -n 5
echo ""
echo "Java AWT/Swing hardcoded color sites (section 2E):"
awk -F: '$1 ~ /\/(test|test\.slow|testFixtures|integrationTest)\// {t++} END { print "  " NR " lines, " NR-t " outside test directories" }' "$WORK/debt-java.txt"
echo ""
if [ -s "$WORK/gtheme.txt" ]; then
  echo "Token injection: Ghidra-style GTheme. Deliver a .theme file that sets only ids from section 5c. Header lookAndFeel must be one of the names on the first line of 5c, written exactly. A theme file holds no [sections] and no integer UI properties such as arcs or row heights; those need code and belong in PDR section 6. Lint it with scripts/gtheme.mjs before the PDR ships."
elif [ -s "$WORK/tw-theme.txt" ]; then
  echo "Token injection: Tailwind v4 @theme block. A missing tailwind.config.* is expected."
elif [ -s "$WORK/tw-import.txt" ] || [ -s "$WORK/tw-vite.txt" ]; then
  echo "Token injection: Tailwind v4 is loaded without tailwind.config.*. Use the CSS custom properties in section 2D, or an @theme block when one is added."
elif [ -s "$WORK/tw-config.txt" ]; then
  echo "Token injection: tailwind.config.* theme extension, plus the CSS custom properties in section 2D."
else
  echo "Token injection: CSS custom properties in section 2D, or a theme file from section 4 or 5b."
fi
echo ""
echo "components.json (shadcn-style) present:"
find . \( "${PRUNE_DIRS[@]}" \) -prune -o -name "components.json" -print 2>/dev/null | head -n 3 || true
echo '```'
