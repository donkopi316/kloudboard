#!/bin/bash
# Design System Linter — runs after Edit/Write on .tsx/.ts files
# Reports violations as feedback to Claude

INPUT=$(cat)
FILE_PATH=$(echo "$INPUT" | jq -r '.tool_input.file_path // .tool_input.filePath // empty')

# Only lint TSX/TSX files in components/ or app/
if [[ -z "$FILE_PATH" ]] || [[ ! "$FILE_PATH" =~ \.(tsx|ts)$ ]]; then
  exit 0
fi

if [[ ! -f "$FILE_PATH" ]]; then
  exit 0
fi

VIOLATIONS=""

# 1. Dark theme classes
DARK_MATCHES=$(grep -n 'dark:' "$FILE_PATH" 2>/dev/null | head -5)
if [[ -n "$DARK_MATCHES" ]]; then
  VIOLATIONS+="VIOLATION: dark: classes found (light mode only!):\n$DARK_MATCHES\n\n"
fi

# 2. Wrong border colors (not #E4E7EB, excluding tailwind defaults and border-t/b/l/r without color)
WRONG_BORDERS=$(grep -nE 'border-\[(#(?!E4E7EB)[A-Fa-f0-9]{6})\]' "$FILE_PATH" 2>/dev/null | head -5)
if [[ -n "$WRONG_BORDERS" ]]; then
  VIOLATIONS+="VIOLATION: Non-standard border colors (should be border-[#E4E7EB]):\n$WRONG_BORDERS\n\n"
fi

# 3. Spinner used for page loading (Loader2 outside of button context)
# Check for Loader2 that's NOT inside a Button (rough heuristic: standalone Loader2 with large size)
SPINNER_MATCHES=$(grep -nE '<Loader2[^/]*className="[^"]*h-(8|10|12|16|20)' "$FILE_PATH" 2>/dev/null | head -5)
if [[ -n "$SPINNER_MATCHES" ]]; then
  VIOLATIONS+="VIOLATION: Large spinner detected — use skeleton loading instead:\n$SPINNER_MATCHES\n\n"
fi

# 4. Text below 12px (text-[10px], text-[11px], etc.)
SMALL_TEXT=$(grep -nE 'text-\[(([0-9]|1[01])px)\]' "$FILE_PATH" 2>/dev/null | head -5)
if [[ -n "$SMALL_TEXT" ]]; then
  VIOLATIONS+="VIOLATION: Body text below 12px found:\n$SMALL_TEXT\n\n"
fi

# 5. Gradient text (common AI-generic pattern)
GRADIENT_TEXT=$(grep -nE 'bg-gradient.*bg-clip-text|text-transparent.*bg-gradient|bg-clip-text.*text-transparent' "$FILE_PATH" 2>/dev/null | head -3)
if [[ -n "$GRADIENT_TEXT" ]]; then
  VIOLATIONS+="WARNING: Gradient text detected (may look AI-generic):\n$GRADIENT_TEXT\n\n"
fi

# 6. rounded-3xl (overly rounded, AI-generic)
OVER_ROUNDED=$(grep -nE 'rounded-3xl|rounded-\[2[0-9]px\]|rounded-\[3[0-9]px\]' "$FILE_PATH" 2>/dev/null | head -5)
if [[ -n "$OVER_ROUNDED" ]]; then
  VIOLATIONS+="WARNING: Overly rounded corners (rounded-3xl) — consider rounded-xl or rounded-2xl:\n$OVER_ROUNDED\n\n"
fi

if [[ -n "$VIOLATIONS" ]]; then
  echo -e "Design System Lint — $(basename "$FILE_PATH"):\n$VIOLATIONS" >&2
  echo -e "Design System Lint — $(basename "$FILE_PATH"):\n$VIOLATIONS"
  # Don't block (exit 0), just inform
  exit 0
fi

exit 0
