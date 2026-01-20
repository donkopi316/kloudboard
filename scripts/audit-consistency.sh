#!/bin/bash

# Design System Consistency Audit Script
# This script finds inconsistencies in rounding and spacing across the codebase

echo "🔍 Design System Consistency Audit"
echo "===================================="
echo ""

# Find hardcoded border radius values
echo "📐 Hardcoded Border Radius Values:"
echo "-----------------------------------"
grep -r "rounded-\[" --include="*.tsx" --include="*.ts" app/ components/ 2>/dev/null | \
  grep -v "node_modules" | \
  sed 's/:/: /' | \
  sort | uniq -c | sort -rn
echo ""

# Find inconsistent spacing patterns
echo "📏 Spacing Gap Patterns:"
echo "------------------------"
grep -rE "gap-[0-9]+" --include="*.tsx" --include="*.ts" app/ components/ 2>/dev/null | \
  grep -v "node_modules" | \
  grep -oE "gap-[0-9]+" | \
  sort | uniq -c | sort -rn
echo ""

# Find card components with inconsistent rounding
echo "🃏 Card Components:"
echo "-------------------"
grep -rE "Card.*className.*rounded" --include="*.tsx" app/ components/ 2>/dev/null | \
  head -20
echo ""

# Find button components with inconsistent rounding  
echo "🔘 Button Components:"
echo "---------------------"
grep -rE "Button.*className.*rounded" --include="*.tsx" app/ components/ 2>/dev/null | \
  head -20
echo ""

# Summary
echo "📊 Summary:"
echo "-----------"
HARDCODED_COUNT=$(grep -r "rounded-\[" --include="*.tsx" --include="*.ts" app/ components/ 2>/dev/null | wc -l | tr -d ' ')
echo "Total hardcoded rounded-[] values: $HARDCODED_COUNT"
echo ""
echo "✅ Run this script regularly to maintain consistency"
echo "📖 See DESIGN_SYSTEM_CONSISTENCY.md for standards"
