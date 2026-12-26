"""Pieces the catalogue's pictures share, over the guide's own kit."""
import random
from parts._common import *
import kit

# Finishes only products have (the guide's library stays as it is).
kit.MATERIALS.update({
    'wood': {'color': '#d0bb9a', 'metal': 0, 'rough': .62, 'bump': 'brushed', 'amount': .8},
    'walnut': {'color': '#86654a', 'metal': 0, 'rough': .42, 'coat': .3, 'bump': 'brushed', 'amount': .6},
    'wood_dark': {'color': '#a5875f', 'metal': 0, 'rough': .66, 'bump': 'brushed', 'amount': .8},
    'beige': {'color': '#cfc6b4', 'metal': 0, 'rough': .4, 'coat': .25, 'bump': 'fine', 'amount': .2},
    'beige_dark': {'color': '#c4b596', 'metal': 0, 'rough': .45, 'coat': .2, 'bump': 'fine', 'amount': .2},
    'black_gloss': {'color': '#0c0e11', 'metal': 0, 'rough': .1, 'coat': 1},
    'white_gloss': {'color': '#f0f1f1', 'metal': 0, 'rough': .22, 'coat': .6},
    'can_red': {'color': '#b4231c', 'metal': 0, 'rough': .28, 'coat': .7},
    'can_blue': {'color': '#1d4f91', 'metal': 0, 'rough': .3, 'coat': .5},
    'glass_door': {'color': '#8fb3c4', 'metal': 0, 'rough': .06, 'alpha': .3, 'coat': 1},
    'glass_lift': {'color': '#bcd6e0', 'metal': 0, 'rough': .04, 'alpha': .16, 'coat': 1},
    'beam': {'color': '#ff4a3d', 'metal': 0, 'rough': .5, 'alpha': .3, 'glow': 1.2},
    'nylon': {'color': '#e8e2cf', 'metal': 0, 'rough': .5, 'bump': 'fine', 'amount': .15},
    'nylon_green': {'color': '#2d7d5a', 'metal': 0, 'rough': .5, 'bump': 'fine', 'amount': .15},
    'gold': {'color': '#d8b368', 'metal': 1, 'rough': .2},
    'paint_white': {'color': '#e9ebec', 'metal': 0, 'rough': .38, 'coat': .3, 'bump': 'fine', 'amount': .15},
    'oxide': {'color': '#7a3528', 'metal': 0, 'rough': .6, 'bump': 'fine', 'amount': .3},
    'mirror': {'color': '#dfe5e8', 'metal': 1, 'rough': .03},
    'stone': {'color': '#bdb6a9', 'metal': 0, 'rough': .3, 'coat': .3, 'bump': 'fine', 'amount': .2},
    'marble': {'color': '#d8d3c8', 'metal': 0, 'rough': .18, 'coat': .5},
})

for k in ('led_red', 'led_green', 'led_amber', 'led_blue'): kit.MATERIALS[k] = {**kit.MATERIALS[k], 'glow': .85}  # their own colour on a white picture, not washed out


def moved(p, since, m):
    """Moves what was drawn in `p` since prim number `since` by a matrix (whole products are drawn at the origin first)."""
    for ob, *_ in p.prims[since:]: ob.data.transform(m)


def at(x, y, z=0, turn=0, tilt=(0, 0, 0)):
    return Matrix.Translation((x, y, z)) @ rot((tilt[0], tilt[1], tilt[2] + turn))


class Placed:
    """with Placed(p, x, y, z, turn): draw at the origin; the piece lands where it belongs."""
    def __init__(self, p, *a, **k): self.p, self.m = p, at(*a, **k)
    def __enter__(self): self.n = len(self.p.prims); return self.p
    def __exit__(self, *e): moved(self.p, self.n, self.m)


def grooved(p, R, n, pitch, at_, ax='x', mat='steel', inner=None, rim=6, d=None, seg=110):
    """A rope wheel's rim: `n` undercut grooves of `pitch`, centred on `at_`."""
    d = d or pitch * .62; w = n * pitch / 2; inner = inner or R - pitch * 1.6; pr = [(inner, -w - rim), (R, -w - rim)]
    for i in range(n):
        c = -w + pitch * (i + .5); pr += [(R - .4, c - d * .62), (R - d * .5, c - d * .5), (R - d * .86, c - d * .24), (R - d * .92, c), (R - d * .86, c + d * .24), (R - d * .5, c + d * .5), (R - .4, c + d * .62)]
    p.lathe(pr + [(R, w + rim), (inner, w + rim)], at_, ax, mat, seg, b=.3, sharp=24)


def plate(p, w, h, t, r, at_, mat='stainless', ax='y', b=.8, holes=()):
    """A flat plate with rounded corners, standing across `ax`."""
    return p.ext(rrect(w, h, r), t, at_, ax, mat, b, holes=holes)


def wires(p, start, ends, r=1.6, mats=('wire_red', 'wire_black', 'wire_blue', 'wire_yellow', 'wire_white', 'wire_brown', 'wire_green', 'wire_grey'), via=None, tip=6):
    """Loose wires from one point to many, each with its bared copper end."""
    for i, e in enumerate(ends):
        s = V(start); e = V(e); mid = V(via) if via else s.lerp(e, .5) + V((0, 0, (e - s).length * .12))
        p.sweep([s, s.lerp(mid, .6), mid.lerp(e, .35), e], r, mats[i % len(mats)], 8, res=6)
        if tip: d = (e - mid).normalized(); p.sweep([e, e + d * tip], r * .55, 'copper', 6, straight=True)


def label(p, w, h, at_, face='-y', mat='print_white', t=.5):
    x, y, z = at_; size = {'-y': (w, t, h), 'x': (t, w, h), '-x': (t, w, h), 'z': (w, h, t)}[face]
    p.box(size, at_, mat, .1)
