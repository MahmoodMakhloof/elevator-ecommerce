"""Pieces several parts share."""
from kit import *

STILL = ((0, 0, 0), None)


def hold(*frames):
    """[(t, move, rot?, stretch?, glow?)…] with the missing pieces filled in."""
    return [(f[0], f[1] if len(f) > 1 and f[1] else (0, 0, 0), f[2] if len(f) > 2 else None, *(f[3:] if len(f) > 3 else ())) for f in frames]


def glow(*steps):
    """[(t, 0..1)…] → a part lighting up and going out, quickly."""
    out = []
    for i, (t, g) in enumerate(steps):
        if i: out.append((max(out[-1][0], t - .12), (0, 0, 0), None, None, out[-1][4]))
        out.append((t, (0, 0, 0), None, None, g))
    return out


def terminal(p, at, d=7, face='-y', mat='zinc'):
    """A clamp with its slotted screw, facing the reader."""
    x, y, z = at; way = {'-y': (0, -1, 0), 'x': (1, 0, 0), '-x': (-1, 0, 0), 'z': (0, 0, 1)}[face]; ax = 'y' if face == '-y' else 'x' if 'x' in face else 'z'
    was, p.small = p.small, True
    p.cyl(d / 2, d * .5, at, ax, mat, .4, 20, seg=1)
    e = d * .26; c = (x + way[0] * e, y + way[1] * e, z + way[2] * e)
    s = {'y': (d * .8, d * .06, d * .13), 'x': (d * .06, d * .8, d * .13), 'z': (d * .8, d * .13, d * .06)}[ax]
    p.box(s, c, 'print_black', 0); p.small = was


def strip(p, n, at, pitch=8, size=(12, 14), mat='plastic_grey', face='-y', labels=None, wire=None):
    """A row of screw terminals along x."""
    x, y, z = at; w = n * pitch
    p.box((w + 2, size[0], size[1]), (x, y, z), mat, .8)
    for i in range(n):
        cx = x - w / 2 + pitch * (i + .5)
        p.box((pitch * .74, 1, size[1] * .62), (cx, y - size[0] / 2 - .1, z), 'plastic_black', 0)
        terminal(p, (cx, y - size[0] / 2 - .6, z), pitch * .56)
        if labels: p.text(labels[i], pitch * .42, (cx, y - size[0] / 2 - .4, z + size[1] * .72), '-y', 'print_white' if mat in ('plastic_dark', 'plastic_black', 'pcb') else 'print_black')


def led(p, at, r=1.5, mat='led_green', face='-y'):
    x, y, z = at; ax = {'-y': 'y', 'z': 'z', 'x': 'x'}[face]
    p.cyl(r, 2.4, at, ax, mat, .5, 16)


def rail(p, w, at, mat='galvanized'):
    """35 mm DIN rail, along x, facing -y."""
    x, y, z = at
    p.ext([(y + 7.5, z - 17.5), (y, z - 17.5), (y, z - 13), (y + 6.2, z - 13), (y + 6.2, z + 13), (y, z + 13), (y, z + 17.5), (y + 7.5, z + 17.5)][::-1], w, (x, 0, 0), 'x', mat, .3)
