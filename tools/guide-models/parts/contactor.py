"""Three-pole contactor: the coil pulls the moving core back and the bridges land on the fixed contacts."""
from parts._common import *


def build():
    m = Model('contactor'); m.camera(az=-62, el=18); m.ghost = ['case_front', 'aux']
    X = (-15, 0, 15)
    p = m.part('case_back', explode=(0, 78, 0))
    p.box((54, 40, 86), (0, 24, 0), 'plastic_grey', 2); p.cutbox((47, 40, 62), (0, 18, 0)); p.cutbox((60, 8, 36), (0, 44, 0))
    p.mark((-27, 24, 36))
    p = m.part('case_front', explode=(-78, -78, -6))
    p.box((54, 50, 74), (0, -21, 0), 'plastic_dark', 2.2); p.cutbox((47, 50, 66), (0, -15, 0)); p.cutbox((13, 12, 15), (0, -45, 6))
    for s in (-1, 1):
        for x in X: p.box((10, 8, 6), (x, -30, s * 36.5), 'plastic_black', .6)
    p.box((44, .5, 14), (0, -46.2, -16), 'print_white', 0); p.text('AC-3  25A  400V', 3.6, (0, -46.6, -13), '-y'); p.text('COIL 220V~', 3.2, (0, -46.6, -19.5), '-y')
    for x, a, b in zip(X, ('L1', 'L2', 'L3'), ('T1', 'T2', 'T3')):
        p.text(a, 4, (x, -46.2, 29), '-y', 'print_white'); p.text(b, 4, (x, -46.2, -30), '-y', 'print_white')
    p.mark((27, -30, 24))

    p = m.part('fixed', explode=(0, 48, 0))  # laminated E core
    p.ext([(38, -25), (38, 25), (10, 25), (10, 16), (28, 16), (28, 6), (10, 6), (10, -6), (28, -6), (28, -16), (10, -16), (10, -25)], 15, (0, 0, 0), 'x', 'steel_dark', .6)
    for x in (-5, -2.5, 0, 2.5, 5): p.box((.35, 29, 50.4), (x, 24.1, 0), 'print_black', 0)
    for z in (-20.5, 20.5): p.ring; p.tube(4.4, 3, 1.4, (0, 9.8, z), 'y', 'copper_plain', .2, 24)
    p.mark((7.5, 33, 20))

    p = m.part('coil', explode=(0, 20, 0))
    p.box((34, 1.6, 32), (0, 9.2, 0), 'plastic_white', .4); p.box((34, 1.6, 32), (0, 27, 0), 'plastic_white', .4)
    k = 11
    for i in range(k): p.ext(rrect(31, 29, 9), 17.4 / k * .96, (0, 10.6 + 16 / k * (i + .4), 0), 'y', 'copper', .55, seg=2)
    p.box((31.6, 7, 29.6), (0, 18, 0), 'plastic_yellow', 1.4)
    p.text('A1', 3.6, (15.95, 18, 8), 'x', 'print_black'); p.text('A2', 3.6, (15.95, 18, -8), 'x', 'print_black')
    for z in (12, -12): p.box((5, 14, 3), (-20, 14, z), 'brass', .4); terminal(p, (-22, 8, z), 6)
    p.mark((16, 18, 0))

    p = m.part('moving', explode=(0, -8, 0))
    p.ext([(-14, -25), (-14, 25), (3, 25), (3, 16), (-5, 16), (-5, 6), (3, 6), (3, -6), (-5, -6), (-5, -16), (3, -16), (3, -25)][::-1], 15, (0, 0, 0), 'x', 'steel_dark', .6)
    for x in (-5, -2.5, 0, 2.5, 5): p.box((.35, 17.3, 50.4), (x, -5.4, 0), 'print_black', 0)
    p.mark((7.5, -10, 21))

    p = m.part('spring', (0, 27, 0), explode=(0, 4, 0))
    for x in (-19.5, 19.5): p.spring(2.6, .6, 34, 9, (x, 10, 0), 'y', 'steel')

    p = m.part('carrier', explode=(0, -34, 0))
    p.box((46, 8, 14), (0, -17, 0), 'plastic_black', 1); p.box((46, 5, 12), (0, -37, 0), 'plastic_black', 1)
    for x in (-22.5, -7.5, 7.5, 22.5): p.box((2.4, 22, 12), (x, -27, 0), 'plastic_black', .5)
    p.box((11, 7, 12), (0, -41.5, 6), 'plastic_white', .8)
    p.mark((23, -37, 0))

    p = m.part('bridge', explode=(0, -34, 26))
    for x in X:
        p.ext([(-25.5, -17), (-24, -17), (-24, 17), (-25.5, 17)], 8, (x, 0, 0), 'x', 'copper_plain', .3)
        for z in (-14, 14): p.cyl(2.6, 1.6, (x, -23.4, z), 'y', 'silver', .4, 24)
        p.spring(3, .55, 8, 4, (x, -30, 0), 'y', 'steel')
    p.mark((0, -25, 15))

    p = m.part('contact', explode=(0, 4, 58))
    q = m.part('contact_b', explode=(0, 4, -58))
    for pt, s in ((p, 1), (q, -1)):
        for x in X:
            pts = [(-16.4, 11), (-18, 11), (-18, 33), (-24, 33), (-24, 46), (-22.4, 46), (-22.4, 34.6), (-16.4, 34.6)]
            pt.ext([(y, s * z) for y, z in (pts if s < 0 else pts[::-1])], 8, (x, 0, 0), 'x', 'copper_plain', .35)
            pt.cyl(2.6, 1.6, (x, -18.7, s * 14), 'y', 'silver', .4, 24)
            terminal(pt, (x, -26, s * 41), 7)
        pt.mark((15, -24, s * 42))

    p = m.part('aux', explode=(66, -40, 0))
    p.box((12, 62, 70), (33.5, -4, 0), 'plastic_dark', 1.6)
    for z in (-28, 28):
        for y in (-20, 6): terminal(p, (33.5, y, z + (7.5 if z > 0 else -7.5)), 5.5, 'z' if z > 0 else 'z')
    p.box((.4, 34, 18), (39.7, -4, 0), 'print_white', 0); p.text('13  14 NO', 4, (40, -4, 4), 'x'); p.text('21  22 NC', 4, (40, -4, -4), 'x')
    p.mark((39.7, -4, 0))

    d = 6; T = (0, 1, 1.25, 4, 4.25, 6)
    go = hold((T[0],), (T[1],), (T[2], (0, d, 0)), (T[3], (0, d, 0)), (T[4],), (T[5],))
    br = hold((T[0],), (T[1],), (T[2], (0, 4, 0)), (T[3], (0, 4, 0)), (T[4],), (T[5],))
    m.clip('work', 6, {'moving': go, 'carrier': go, 'bridge': br, 'spring': hold((T[0], None, None, (1, 1, 1)), (T[1], None, None, (1, 1, 1)), (T[2], None, None, (1, .82, 1)), (T[3], None, None, (1, .82, 1)), (T[4], None, None, (1, 1, 1)), (T[5], None, None, (1, 1, 1))),
                       'coil': glow((0, 0), (1, 1), (4, 0), (6, 0)), 'contact': glow((0, 0), (1.35, .9), (4.1, 0), (6, 0)), 'contact_b': glow((0, 0), (1.35, .9), (4.1, 0), (6, 0))})
    # a welded contact: the coil lets go, the current does not stop
    st = hold((0,), (1,), (1.25, (0, d, 0)), (3, (0, d, 0)), (3.2, (0, d * .6, 0)), (6, (0, d * .6, 0)))
    m.clip('fault', 6, {'moving': st, 'carrier': st, 'bridge': hold((0,), (1,), (1.25, (0, 4, 0)), (6, (0, 4, 0))), 'coil': glow((0, 0), (1, 1), (3, 0), (6, 0)), 'contact': glow((0, 0), (1.35, .9), (6, .9)), 'contact_b': glow((0, 0), (1.35, .9), (6, .9))})
    # too little voltage on the coil: it chatters
    ch = [(0,), (1,)] + [(1.2 + i * .14, (0, d * (.95 if i % 2 else .35), 0)) for i in range(26)] + [(5, ), (6,)]
    m.clip('low', 6, {'moving': hold(*ch), 'carrier': hold(*ch), 'bridge': hold(*[(f[0], (0, 4 * (f[1][1] / d), 0)) if len(f) > 1 else f for f in ch]), 'coil': glow((0, 0), (1, .35), (4.9, 0), (6, 0)), 'contact': glow((0, 0), (1.3, .5), (4.9, 0), (6, 0)), 'contact_b': glow((0, 0), (1.3, .5), (4.9, 0), (6, 0))})
    return m
