#!/bin/bash
# Regression Guard — runs after Edit/Write on tracked files
# Warns Claude if changes were made outside the likely target area

INPUT=$(cat)
FILE_PATH=$(echo "$INPUT" | jq -r '.tool_input.file_path // .tool_input.filePath // empty')

# Only check tracked files
if [[ -z "$FILE_PATH" ]] || [[ ! -f "$FILE_PATH" ]]; then
  exit 0
fi

# Only check tsx/ts files
if [[ ! "$FILE_PATH" =~ \.(tsx|ts)$ ]]; then
  exit 0
fi

# Get the git diff for this specific file (unstaged changes vs HEAD)
DIFF=$(git diff HEAD -- "$FILE_PATH" 2>/dev/null)

if [[ -z "$DIFF" ]]; then
  exit 0
fi

# Count total changed hunks
HUNK_COUNT=$(echo "$DIFF" | grep -c '^@@')

# Count total lines changed (added + removed)
LINES_ADDED=$(echo "$DIFF" | grep -c '^+[^+]')
LINES_REMOVED=$(echo "$DIFF" | grep -c '^-[^-]')
TOTAL_CHANGED=$((LINES_ADDED + LINES_REMOVED))

# Warn if changes are spread across many hunks (suggests touching unrelated areas)
if [[ $HUNK_COUNT -gt 8 && $TOTAL_CHANGED -gt 80 ]]; then
  echo "REGRESSION WARNING for $(basename "$FILE_PATH"): $HUNK_COUNT change regions, $TOTAL_CHANGED lines modified. This is a large diff spread across many areas — verify no unrelated code was reverted. Use 'git diff HEAD -- $FILE_PATH' to review."
  exit 0
fi

# Warn about very large single-file changes
if [[ $TOTAL_CHANGED -gt 200 ]]; then
  echo "REGRESSION WARNING for $(basename "$FILE_PATH"): $TOTAL_CHANGED lines changed (+$LINES_ADDED/-$LINES_REMOVED). Large change — verify no unrelated sections were affected."
  exit 0
fi

exit 0
