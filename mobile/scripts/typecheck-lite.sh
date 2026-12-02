#!/usr/bin/env bash
# Type-check our own code without node_modules.
#
#   bash scripts/typecheck-lite.sh [core|customer|business|all]   (default: all)
#
# Missing third-party modules become `any`; the errors that causes (module not
# found, implicit any in callbacks passed to untyped components…) are
# filtered out so only real errors in our code remain. Minimal typings for
# react / react/jsx-runtime / zustand live in scripts/shims so hooks, our own
# component props and stores ARE checked. With node_modules installed, prefer
# the real thing: `npx tsc -p apps/<app>` (inside each workspace).
set -euo pipefail
cd "$(dirname "$0")/.."
exec node scripts/typecheck-lite.js "${1:-all}"
