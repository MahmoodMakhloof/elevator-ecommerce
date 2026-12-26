"""The catalogue's pictures:  python3 shelves.py [slug …] [--draft]

One square 3D picture per category (frontend-client/public/images/categories/<slug>.webp), on white like the product
photos. Parts the guide already has are taken from their own models (parts/), the rest is drawn in shelves/.
"""
import importlib, json, os, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import bpy
import build as studio_
from kit import *
from shelves import _common  # noqa: F401  (adds the products' finishes)

OUT = os.path.join(HERE, '..', '..', 'frontend-client/public/images/categories'); SIZE = 800; SMALL = 320  # <slug>-s.webp: the tiles
# slug → (module, function): the scene of each place and each part.
PICTURES = json.load(open(os.path.join(HERE, 'shelves', 'pictures.json')))


class Shelf(Model):
    """A model for one picture; `borrow` brings pieces of a guide model into it."""
    def extent(self):
        c = [ob.matrix_world @ v.co for p in self.parts.values() for ob, *_ in p.prims for v in ob.data.vertices]
        return V([min(v[i] for v in c) for i in range(3)]), V([max(v[i] for v in c) for i in range(3)])

    def borrow(self, mod, names, move=None, hide=(), ground=None):
        keep = {}; outer = self
        class Inner(Model):
            def __init__(self, key, scale=.01):
                self.key, self.scale, self.parts, self.mats, self.clips = key, scale, {}, outer.mats, {}
                self.cam = dict(outer.cam); self.ghost = []; self.views = {}
        was = mod.Model; mod.Model = Inner
        try: src = mod.build()
        finally: mod.Model = was
        self.src = src
        if names is None and move is None: self.cam.update({k: v for k, v in src.cam.items() if k in ('az', 'el', 'fill')})
        if ground is not None:  # stands on the same floor as the rest
            z = min((ob.matrix_world @ v.co).z for k, p in src.parts.items() if k not in hide for ob, *_ in p.prims for v in ob.data.vertices); move = Matrix.Translation((0, 0, ground - z)) @ (move or Matrix())
        for k, p in src.parts.items():
            if (names is None or k in names) and k not in hide:
                p.model = self; p.parent = None; self.parts[f'{src.key}.{k}'] = p; keep[k] = p
                if move is not None:
                    for ob, *_ in p.prims: ob.data.transform(move)
                    p.pivot = move @ p.pivot
            else:
                for ob, *_ in p.prims: bpy.data.objects.remove(ob)
        return keep


def white(src, dst, size=SIZE):
    """On white, subject centred with an even margin, its floor shadow fading out."""
    import numpy as np
    from PIL import Image
    im = Image.open(src).convert('RGBA'); a = np.asarray(im).astype('f4'); h, w = a.shape[:2]
    shade = (a[..., :3].max(axis=2) < 40) & (a[..., 3] < 250); al = a[..., 3] / 255
    # Only the shadow near the subject stays: the wide grey of a lit room would draw the picture's own square on the tile.
    y, x = np.nonzero(~shade & (al > .5)); cx, cy, rx, ry = (x.min() + x.max()) / 2, y.max() - (y.max() - y.min()) * .18, (x.max() - x.min()) / 2 + w * .1, (y.max() - y.min()) * .3 + h * .1
    d = np.hypot((np.arange(w)[None] - cx) / min(rx, w * .49), (np.arange(h)[:, None] - cy) / min(ry, max(1, h - 2 - cy))); m = np.clip((1 - d) / .55, 0, 1); m = m * m * (3 - 2 * m)
    al = np.where(shade, np.clip(al - .07, 0, 1) * m, al)[..., None]
    out = Image.fromarray((a[..., :3] * al + 255 * (1 - al)).round().astype('uint8')).resize((size, size), Image.LANCZOS)
    os.makedirs(os.path.dirname(dst), exist_ok=True); out.save(dst, 'WEBP', quality=84, method=6); small(out, dst)


def small(im, dst):
    from PIL import Image
    im.resize((SMALL, SMALL), Image.LANCZOS).save(dst.replace('.webp', '-s.webp'), 'WEBP', quality=80, method=6)


def make(slug, draft=False):
    t0 = time.time(); mod, fn = PICTURES[slug].split('.')
    m = Shelf(slug); m.camera(aspect=1, fov=24); getattr(importlib.import_module(f'shelves.{mod}'), fn)(m); m.finish()
    obs = list(m.objects.values()); lo, hi = studio_.bounds(obs); studio_.studio(m, lo, hi)
    pos, _, q = studio_.camera_for(m, obs, 1, pad=m.cam.get('pad', 1.12)); studio_.place_camera(m, pos, q)
    n = 480 if draft else SIZE; os.makedirs(studio_.TMP, exist_ok=True); png = f'{studio_.TMP}/shelf-{slug}.png'
    studio_.render(m, png, n, n, 14 if draft else 26)
    dst = f'{studio_.TMP}/shelf-{slug}.webp' if draft else f'{OUT}/{slug}.webp'; white(png, dst, n)
    print(f'{slug}: {sum(len(p.vertices) - 2 for ob in obs for p in ob.data.polygons):,} triangles, {time.time() - t0:.0f}s, {os.path.getsize(dst) // 1024} KB', flush=True)


if __name__ == '__main__':
    keys = [a for a in sys.argv[1:] if not a.startswith('--')] or list(PICTURES)
    for k in keys:
        try: make(k, '--draft' in sys.argv)
        except Exception as e:  # one bad scene does not stop the batch
            import traceback; traceback.print_exc(limit=-3); print(f'{k}: FAILED {e}', flush=True)
