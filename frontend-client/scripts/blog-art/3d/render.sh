#!/bin/bash
# render.sh lo|hi <file> <scene...>   one or more scenes into out/ (lo: a quick test, hi: the real picture)
# render.sh all                       everything in queue.txt that is not in out/ yet
cd "$(dirname "$0")" || exit 1
mkdir -p out; [ -f tex_card.png ] || { python3 -I textures.py && python3 -I textures2.py; } || exit 1
if [ "$1" = all ]; then
  while read -r f n; do [ -z "$f" ] || [ -f "out/$n.png" ] || python3 -I "$f.py" "$n" hi > "out/$n.log" 2>&1 || echo "$n FAILED (out/$n.log)"; done < queue.txt
else
  q=$1; f=$2; shift 2; for n in "$@"; do python3 -I "$f.py" "$n" "$q" > "out/$n.log" 2>&1 || echo "$n FAILED (out/$n.log)"; done
fi
