#!/usr/bin/env bash
# Records a portal demo against the isolated stack and encodes it to MP4.
#   scripts/ci/browser-stack.sh up     (fresh, seeded, never production)
#   e2e/demo/record.sh supplier|factory [out-dir]
set -euo pipefail
cd "$(dirname "$0")/.."
which="${1:?supplier|factory}"
out="${2:-demo-out/$which}"
rm -rf "$out"; mkdir -p "$out"
npx tsx "demo/${which}-demo.ts" "$out"
ffmpeg -y -loglevel error -i "$out/raw.webm" -c:v libx264 -preset slow -crf 22 -pix_fmt yuv420p -movflags +faststart "$out/$which.mp4"
echo "video: $out/$which.mp4 ($(du -h "$out/$which.mp4" | cut -f1), $(ffprobe -v error -show_entries format=duration -of csv=p=0 "$out/$which.mp4" | cut -d. -f1)s)"
