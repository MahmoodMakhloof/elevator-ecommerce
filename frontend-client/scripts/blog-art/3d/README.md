# Article pictures, in 3D

Every cover and numbered figure in the 30 articles is a scene modelled here and rendered with
Blender/Cycles, so the pictures are ours: no supplier photos, no stock.

```bash
pip install bpy==5.3.1 pillow playwright   # Python 3.13; no Blender window needed, CPU is enough
./render.sh lo scenes5 electricity         # quick test  -> out/electricity_lo.png  (~10 s)
./render.sh hi scenes5 electricity         # real render -> out/electricity.png     (1–4 min)
./render.sh all                            # everything in queue.txt still missing
python3 -I export.py                       # out/ -> public/images/blog/*.webp + picture-sizes.ts
python3 -I contact.py                      # contact sheets in out/ to look at before committing
```

| File | What is in it |
|---|---|
| `kit.py` | materials, lights, camera, basic shapes |
| `machine.py`, `cabin.py`, `control.py`, `lobby.py`, `props.py`, `tower.py` | the elevator parts: machines, car, control panel, entrance, tools, the cut-open shaft |
| `scenes*.py`, `tower.py` | one function per article cover |
| `figs.py` | the pictures inside the articles; each also saves where its parts are (`out/<name>.json`) |
| `textures.py`, `textures2.py` | labels and papers with Arabic text, drawn by the browser so letters join correctly |
| `export.py` | crop, Montra mark, numbered pins and dimension lines, WebP |

**A new figure:** add a function to `figs.py`, a line to `queue.txt` and to `FIGS` in `export.py`. The
order of the pins there is the order of the `<ol>` right after `figure()` in the article: the picture
carries only numbers and the names are real text under it (searchable, readable on a phone).

Rules: no brand names or logos of others on parts, no prices on pictures, numbers only on pins, and look
at every exported picture before committing it.
