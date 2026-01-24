#!/bin/bash

# Script to find hardcoded text in frontend-trader
# This helps identify strings that need to be moved to translations

echo "🔍 Searching for hardcoded text in frontend-trader..."
echo ""
echo "=================================================="
echo "Potential hardcoded strings in TSX/TS files:"
echo "=================================================="
echo ""

# Find strings in JSX/TSX that might be hardcoded
# Excludes: imports, comments, translation keys, className, etc.
grep -r \
  --include="*.tsx" \
  --include="*.ts" \
  --exclude-dir="node_modules" \
  --exclude-dir=".next" \
  --exclude="translations.ts" \
  -E '>[A-Z][a-z]{2,}|"[A-Z][a-z]{3,}|'\''[A-Z][a-z]{3,}' \
  app/ components/ 2>/dev/null | \
  grep -v "import" | \
  grep -v "className" | \
  grep -v "placeholder" | \
  grep -v "//" | \
  grep -v "console" | \
  grep -v "export" | \
  head -50

echo ""
echo "=================================================="
echo "Button/Link text that might need translation:"
echo "=================================================="
echo ""

grep -r \
  --include="*.tsx" \
  --exclude-dir="node_modules" \
  --exclude-dir=".next" \
  -E '<Button[^>]*>[A-Za-z]|<Link[^>]*>[A-Za-z]' \
  app/ components/ 2>/dev/null | \
  head -20

echo ""
echo "=================================================="
echo "Title/Heading text:"
echo "=================================================="
echo ""

grep -r \
  --include="*.tsx" \
  --exclude-dir="node_modules" \
  --exclude-dir=".next" \
  -E '<h[1-6][^>]*>[A-Za-z]|<CardTitle[^>]*>[A-Za-z]' \
  app/ components/ 2>/dev/null | \
  head -20

echo ""
echo "✅ Search complete!"
echo ""
echo "💡 Tips:"
echo "  - Review the results above"
echo "  - Move hardcoded strings to lib/i18n/translations.ts"
echo "  - Use t.section.key in components"
echo "  - Test both Arabic and English"
echo ""
