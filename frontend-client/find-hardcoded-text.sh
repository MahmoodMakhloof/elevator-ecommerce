#!/bin/bash

# Script to find potentially hardcoded English text in components
# This helps identify text that needs to be moved to translations

echo "🔍 Searching for hardcoded text in components..."
echo ""

# Search for common English words in JSX/TSX files
# Excludes: imports, comments, className, type definitions, console logs

echo "📝 Found potential hardcoded text:"
echo "=================================="

# Search for text in JSX tags and attributes (excluding className, imports, etc.)
grep -r \
  --include="*.tsx" \
  --include="*.ts" \
  --exclude-dir="node_modules" \
  --exclude-dir=".next" \
  --exclude="*.test.*" \
  --exclude="translations.ts" \
  -E '(>|=")[A-Z][a-z]+' \
  app/ components/ \
  | grep -v "className" \
  | grep -v "import" \
  | grep -v "export" \
  | grep -v "console" \
  | grep -v "// " \
  | grep -v "aria-label" \
  | head -50

echo ""
echo "=================================="
echo ""
echo "💡 Tips:"
echo "  1. Review each line above"
echo "  2. Move hardcoded text to lib/i18n/translations.ts"
echo "  3. Replace with {t.section.key}"
echo "  4. Test in both Arabic and English"
echo ""
echo "📚 See LOCALIZATION_TEMPLATE.md for help"
