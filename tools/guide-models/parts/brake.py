"""Drum brake of a geared traction machine: springs close it, the coil opens it."""
from parts._common import *


def build():
    m = Model('brake'); m.camera(az=-36, el=17)
    # base, pins and the bracket that carries the coil
    p = m.part('base')
    p.box((128, 300, 24), (0, 0, -181), 'paint_body', 3)
    for x in (-44, 44):
        for y in (-128, 128): p.bolt(14, (x, y, -169))
    for s in (-1, 1):
        for x in (-36, 36):
            p.ext(arc(s * 92, -142, 20, 0, 180) + [(s * 92 - 27, -170), (s * 92 + 27, -170)], 12, (x, 0, 0), 'x', 'paint_body', 1.5)
        p.cyl(9.5, 96, (0, s * 92, -142), 'x', 'steel', 1.2)
        for x in (-50, 50): p.cyl(13, 4, (x, s * 92, -142), 'x', 'zinc', .6)
    p.ext([(-58, -170), (58, -170), (52, 100), (40, 150), (-40, 150), (-52, 100)], 14, (-62, 0, 0), 'x', 'paint_body', 2)
    p.box((52, 66, 30), (-34, 0, 148), 'paint_body', 3)

    p = m.part('drum', explode=(150, 0, 0))
    p.lathe([(19, -55), (36, -55), (36, -9), (86, -9), (84, -43), (99.4, -43), (99.4, 43), (84, 43), (86, 9), (36, 9), (36, 55), (19, 55)], (0, 0, 0), 'x', 'cast_iron', 96, b=1.6)
    p.tube(100, 99, 72, (0, 0, 0), 'x', 'steel', .3, 96)
    for i, c in enumerate(p.ring(6, 62, (9, 0, 0), 'x')):
        p.cyl(13, 14, (c[0] + 6, c[1], c[2]), 'x', 'rubber', 1.5, 28); p.bolt(11, (c[0] + 13, c[1], c[2]), 'x', 1)
    p.cyl(18.8, 250, (12, 0, 0), 'x', 'steel_bright', 1.5, 48)
    p.box((52, 6, 7), (92, 0, 18.5), 'steel', .6)
    p.mark((43, 0, -72))

    for s, side in ((-1, 'l'), (1, 'r')):
        a = m.part(f'arm_{side}', (0, s * 92, -142), (0, s * 105, 0))
        pts = [(92 + 19 * cos(rad(t)), -142 + 19 * sin(rad(t))) for t in range(-180, 1, 20)] + [(147, -72), (152, 0), (148, 74), (136, 138), (133, 250)] + arc(119, 250, 14, 0, 180, 8) + [(105, 138), (123, 72), (127, 0), (123, -72)]
        a.ext([(s * y, z) for y, z in (pts if s > 0 else pts[::-1])], 54, (0, 0, 0), 'x', 'paint_grey', 3, holes=[(s * 119, 238, 8)])
        c0, c1 = (50, 130) if s > 0 else (230, 310)
        a.tube(126, 109.5, 78, (0, 0, 0), 'x', 'cast_iron', 1.5, 90, c0, c1)
        # adjusting screw that meets the plunger
        a.cyl(6.4, 74, (0, s * 122, 165), 'y', 'zinc', .8, 24); a.nut(12, (0, s * 100, 165), 'y'); a.nut(12, (0, s * 146, 165), 'y')
        l = m.part(f'lining_{side}', (0, s * 105, 0), (0, -s * 46, 0), parent=f'arm_{side}')
        l.tube(109.5, 100.6, 74, (0, 0, 0), 'x', 'friction', .8, 90, c0 + 1, c1 - 1)
        for y in (-22, 0, 22):
            for x in (-24, 24):
                r_ = Matrix.Rotation(rad(y * s), 3, 'X') @ V((0, s * 100.4, 0))
                l.cyl(4, 1.2, (x, r_.y, r_.z), 'y', 'brass', .2, 18, r=(y * s, 0, 0))
        q = m.part(f'spring_{side}', (0, s * 196, 238), (0, s * 190, 0))
        q.spring(18, 3.4, 60, 6, (0, s * 165, 238), 'y')
        n = m.part(f'nut_{side}', (0, s * 200, 238), (0, s * 245, 0))
        n.cyl(20, 4, (0, s * 197.5, 238), 'y', 'zinc', .6); n.nut(13, (0, s * 205, 238), 'y'); n.nut(13, (0, s * 216, 238), 'y', h=7)
        g = m.part(f'plunger_{side}', (0, s * 59, 165), (0, s * 34, 150))
        g.cyl(11, 46, (0, s * 62, 165), 'y', 'steel_bright', 1.2); g.cyl(17, 5, (0, s * 63, 165), 'y', 'rubber', 1)

    p = m.part('coil', (0, 0, 165), (0, 0, 150))
    p.lathe([(13, -59), (44, -59), (47, -54), (47, 54), (44, 59), (13, 59)], (0, 0, 165), 'y', 'paint_dark', 72, b=1.5)
    for s in (-1, 1):
        for c in p.ring(4, 33, (0, s * 59, 165), 'y', 45): p.bolt(6, c, 'y', s, 'cap', washer=False)
    for y in (-30, -18, 18, 30): p.tube(49, 46.5, 5, (0, y, 165), 'y', 'paint_dark', 1, 72)
    p.box((26, 30, 1), (0, 0, 212.4), 'aluminium', .2); p.text('U= 180V  100%ED', 3, (0, 0, 213), 'z', r=90)
    p.cyl(6, 214, (0, -98, 238), 'y', 'steel', .6, 24); p.cyl(6, 214, (0, 98, 238), 'y', 'steel', .6, 24)
    p.box((30, 26, 34), (0, 0, 228), 'paint_dark', 2)
    p.cyl(8, 16, (-30, 0, 212), 'z', 'plastic_black', 1.2, 24); p.sweep([(-30, 0, 214), (-30, 0, 244), (-46, 0, 262), (-90, 8, 250), (-112, 14, 200), (-116, 14, 120)], 4.2, 'wire_black')

    p = m.part('lever', (52, 0, 165), (90, 0, 150))
    p.cyl(17, 14, (54, 0, 165), 'x', 'steel', 1.5); p.bolt(10, (61, 0, 165), 'x', 1)
    p.ext([(-9, -8), (9, -8), (8, 118), (-8, 118)], 8, (56, 0, 165), 'x', 'steel', 1.5, r=(-14, 0, 0))
    k = Matrix.Rotation(rad(-14), 3, 'X') @ V((0, 0, 138)); p.cyl(11, 58, (56, k.y, 165 + k.z), 'z', 'plastic_red', 4, 32, r=(-14, 0, 0))

    p = m.part('switch', (0, -172, 60), (0, -170, 0))
    p.box((34, 5, 150), (0, -188, -96), 'galvanized', 1); p.box((34, 40, 5), (0, -170, -168), 'galvanized', 1)
    p.box((34, 5, 90), (0, -188, 20), 'galvanized', 1)
    p.box((26, 24, 46), (0, -173, 34), 'plastic_blue', 2); p.box((26.4, 24.4, 8), (0, -173, 14), 'plastic_black', 1)
    p.cyl(3, 8, (0, -157, 42), 'y', 'plastic_red', .5, 18)
    p.sweep([(0, -173, 10), (0, -173, -20), (6, -176, -60), (6, -180, -140)], 3, 'wire_black')
    p.mark((0, -172, 60))

    o, ang = 7, 2.3
    T = [0, .5, .9, 4.3, 4.6, 6]
    def seq(rest, open_): return [(T[0], *rest), (T[1], *rest), (T[2], *open_), (T[3], *open_), (T[4], *rest), (T[5], *rest)]
    z = ((0, 0, 0), None)
    m.clip('work', 6, {
        'arm_l': seq(z, ((0, 0, 0), ((1, 0, 0), ang))), 'arm_r': seq(z, ((0, 0, 0), ((1, 0, 0), -ang))),
        'plunger_l': seq(z, ((0, -o, 0), None)), 'plunger_r': seq(z, ((0, o, 0), None)),
        'spring_l': seq((*z, (1, 1, 1)), (*z, (1, .74, 1))), 'spring_r': seq((*z, (1, 1, 1)), (*z, (1, .74, 1))),
        'drum': [(0, (0, 0, 0), ((1, 0, 0), 0)), (.9, (0, 0, 0), ((1, 0, 0), 0)), (4.7, (0, 0, 0), ((1, 0, 0), 900)), (6, (0, 0, 0), ((1, 0, 0), 900))],
    })
    # one side stays shut: its lining rubs on the turning drum
    one = {k: v for k, v in m.clips['work'][1].items() if k not in ('arm_l', 'plunger_l', 'spring_l')}
    m.clip('fault', 6, one | {'lining_l': glow((0, 0), (1.5, .3), (2.2, .6), (3, 1), (4.8, .4), (6, .4))})
    return m
