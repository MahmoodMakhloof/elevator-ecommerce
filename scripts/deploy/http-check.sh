#!/usr/bin/env bash
# Public availability check after a deploy, from the GitHub runner:
#   http-check.sh <url>...
# Each URL must answer with an HTTP status below 500 (a 401 from the
# basic-auth-protected admin, or a redirect, still proves nginx -> app
# works). Connection failures and 5xx are retried, then fail the run.
set -euo pipefail

attempts="${HTTP_CHECK_ATTEMPTS:-12}"
interval="${HTTP_CHECK_INTERVAL:-10}"
failed=0

for url in "$@"; do
  ok=false
  for i in $(seq 1 "$attempts"); do
    code="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 15 "$url" 2>/dev/null || true)"
    if [[ "$code" =~ ^[1-4][0-9][0-9]$ ]]; then
      echo "$url -> $code"
      ok=true
      break
    fi
    echo "$url -> ${code:-no answer} (attempt $i/$attempts)"
    [ "$i" -lt "$attempts" ] && sleep "$interval"
  done
  if ! $ok; then
    echo "::error::$url is not serving (last status: ${code:-none})"
    failed=1
  fi
done
exit "$failed"
