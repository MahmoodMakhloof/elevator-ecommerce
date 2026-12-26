"""Traction ropes: how one is made, how its end is held, and what a worn one looks like."""
from parts._common import *


def strand(p, pts_of, R, r_, a0, pitch, z0, z1, wires=7, mat='steel_bright', cut=None):
    """One strand of wires laid round the rope's core."""
    n = max(2, int(abs(z1 - z0) / 9))
    for w in range(wires):
        ps = []
        for i in range(n + 1):
            z = z0 + (z1 - z0) * i / n; a = a0 + 2 * pi * (z - z0) / pitch; b = 2 * pi * w / (wires - 1) - 2 * pi * (z - z0) / (pitch * .42)
            rr = 0 if w == wires - 1 else r_ * .66
            c = V((R * cos(a), R * sin(a), 0)); u = V((cos(a), sin(a), 0))
            ps.append(pts_of(c + u * rr * cos(b) + V((0, 0, 1)) * 0 + V((-sin(a), cos(a), 0)) * rr * sin(b), z))
        p.sweep(ps, r_ * .36, mat, 6, res=1, straight=True)


def build():
    m = Model('ropes'); m.camera(az=-66, el=15)
    # hitch: plate, rods, springs, sockets, four ropes
    p = m.part('plate', explode=(0, 40, 0)); p.box((300, 90, 14), (90, 70, 120), 'paint_dark', 2); p.box((300, 14, 60), (90, 118, 96), 'paint_dark', 2); p.mark((220, 26, 120))
    xs = [-10, 57, 124, 191]
    p = m.part('rod', explode=(0, 0, 30)); [p.cyl(8, 250, (x, 70, 120), 'z', 'zinc', 1, 24) for x in xs]; p.mark((191, 62, 40))
    p = m.part('spring', explode=(0, 0, 70)); [p.spring(17, 3.6, 78, 6, (x, 70, 168), 'z', 'steel_dark') for x in xs]; [p.cyl(21, 4, (x, 70, 209), 'z', 'zinc', .6, 32) for x in xs]; p.mark((124, 52, 172))
    p = m.part('nut', explode=(0, 0, 130)); [(p.nut(15, (x, 70, 218), 'z'), p.nut(15, (x, 70, 231), 'z', h=9), p.cyl(1.8, 26, (x, 70, 241), 'y', 'steel', .3, 10)) for x in xs]; p.mark((191, 58, 222))
    p = m.part('socket', explode=(0, 0, -40))
    for x in xs: p.ext([(x - 15, -8), (x + 15, -8), (x + 27, -74), (x - 27, -74)][::1], 34, (0, 70, 0), 'y', 'cast_iron', 2); p.cutbox((32, 22, 60), (x, 70, -46)); p.box((34, 30, 12), (x, 70, 0), 'cast_iron', 2)
    p.mark((57, 52, -20))
    p = m.part('wedge', explode=(0, -60, -40)); [p.ext([(x - 7, -20), (x + 7, -20), (x + 13, -66), (x - 13, -66)], 17, (0, 70, 0), 'y', 'steel', 1.4) for x in xs]; p.mark((124, 61, -46))
    p = m.part('rope', explode=(0, 0, -80)); [p.sweep([(x + 17, 70, -64), (x + 10, 70, -84), (x, 70, -120), (x, 70, -216)], 6.5, 'rope', 14, res=5) for x in xs]; [p.sweep([(x - 17, 70, -64), (x - 14, 70, -90), (x - 11, 70, -132)], 6.5, 'rope', 14) for x in xs]
    p.mark((191, 63, -190))
    p = m.part('clip', explode=(0, -50, -80)); [p.box((30, 12, 10), (x - 5, 62, -118), 'zinc', 1.4) for x in xs]; p.mark((57, 56, -118))
    # an enlarged piece of rope lying in front, opened at one end
    base = lambda q, z: (-230 + z, -120 + q.x, -215 + q.y)
    p = m.part('core', explode=(-70, 0, 0)); p.sweep([(-300, -120, -215), (120, -120, -215)], 17, 'paper', 20, straight=True); p.mark((-292, -120, -200))
    p = m.part('strand', explode=(0, 0, 0))
    for i in range(8): strand(p, base, 27.5, 10.4, 2 * pi * i / 8, 420, 0, 350, mat='steel_bright')
    p.mark((-40, -152, -196))
    p = m.part('wire', explode=(-40, -60, 20))
    strand(p, lambda q, z: (-230 - z * .8, -120 + q.x - z * .28, -215 + q.y + z * .22), 27.5, 10.4, 3.6, 420, 0, 90, mat='steel_bright'); p.mark((-292, -168, -188))
    # three samples: sound, broken wires, thinned and rusty
    for k, x, r_, mat in (('good', 262, 11, 'rope'), ('broken', 306, 11, 'rope'), ('thin', 350, 8.6, 'friction')):
        p = m.part(k, explode=(0, -40, 0)); p.sweep([(x, -120, -250), (x, -120, -80)], r_, 'rope', 18, straight=True, strands=8); p.box((36, 36, 8), (x, -120, -250), 'plastic_dark', 2)
        if k == 'broken':
            p.small = True
            import random; rnd = random.Random(5)
            for i in range(13): a = rad(200 + rnd.uniform(-10, 150)); z = -165 + rnd.uniform(-46, 46); u = V((cos(a), sin(a), 0)); o = V((x, -120, z)); p.sweep([o + u * r_ * .8, o + u * (r_ + 4) + V((0, 0, 4)), o + u * (r_ + 9) + V((rnd.uniform(-3, 3), 0, rnd.uniform(5, 11)))], .75, 'steel_bright', 6, res=2)
            p.small = False
        if k == 'thin':
            for z, h in ((-196, 22), (-138, 34)): p.tube(r_ + .7, r_ - 1, h, (x, -120, z), 'z', 'rust', .3, 24)
        p.mark((x, -120 - r_, -120))
    return m
