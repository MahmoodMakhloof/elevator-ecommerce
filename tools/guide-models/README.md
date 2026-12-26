# The guide's 3D parts

Every part of the lift the maintenance guide teaches, drawn in code in millimetres (`parts/*.py`, with `kit.py`), then built
into what the site and the apps show. What the files are for: `docs/MAINTENANCE_GUIDE.md`.

```bash
pip install bpy pillow numpy playwright && playwright install chromium
cd tools/guide-models && npm ci

python3 build.py                      # all of them (about 5 minutes each on 2 cores)
python3 build.py contactor --draft    # one, quickly, to look at
python3 build.py contactor --only=data  # after changing only movements, camera or part names
python3 cards.py                      # the pictures shared links show (after a new model or title)
node ../../scripts/sync-shared.mjs    # build.py writes packages/guides/views.ts
```

## A part file

```python
from parts._common import *


def build():
    m = Model('relay'); m.camera(az=-52, el=20); m.ghost = ['cover']  # a ghost is see-through on the live model
    p = m.part('coil', explode=(0, 0, 19))      # one mesh: moved, lit and picked by this name
    p.coil(7.6, 3.4, 17.4, (3, 0, 17), 'z', 'copper', .9, 48)
    p.mark((3, -7.6, 21))                       # where its number stands
    m.clip('work', 6, {'armature': [...]})      # a movement a lesson runs: seconds, then each part's keys
    return m
```

- The name of a part is what the lesson, the map and the tests use. Two halves of one piece: `door_l`, `door_r`.
- Materials are shared with the website: `frontend-client/lib/guide3d/materials.json`. The pictures and the live model look the same.
- Bolts, springs and print are drawn `small`: they stay out of the shading map, which keeps the files light (100 to 600 KB).
- No maker's name or logo on a model, and no copy of a maker's drawing.
- Temporary files go to `/tmp/guide-models` (`GUIDE_TMP` moves them).

## The catalogue's pictures

`shelves.py` draws the 51 pictures of the store's places and shelves on white (`frontend-client/public/images/categories`), from
the guide's own parts where there is one (`borrow`) and from the scenes in `shelves/`. `shelves/pictures.json` says which scene
is whose.

```bash
python3 shelves.py                     # all of them (about 50 minutes on 2 cores)
python3 shelves.py door-cams --draft   # one, quickly, to look at (/tmp/guide-models/shelf-door-cams.webp)
python3 shelves.py door-cams           # the real one, and its small twin -s
```

The address of a picture carries a version (`?v=1` in the database): raise it when a picture changes.
