"""Worm-geared traction machine: worm, bronze wheel, oil, traction sheave and ropes."""
from parts._common import *


def build():
    m = Model('gearbox'); m.camera(az=-122, el=17); m.ghost = ['cover', 'housing']
    W, WR = 128, 30; zw = -(W + WR - 4)
    out = arc(0, 0, 158, 0, 180, 28) + [(-158, zw + 20), (-150, zw - 48), (150, zw - 48), (158, zw + 20)]
    inn = arc(0, 0, 146, 0, 180, 28) + [(-146, zw + 22), (-138, zw - 38), (138, zw - 38), (146, zw + 22)]
    p = m.part('housing', explode=(40, 0, 0))
    p.ext(out, 104, (0, 0, 0), 'x', 'paint_body', 3)
    bm = bmesh.new(); lo = [bm.verts.new((-60, y, z)) for y, z in inn]; hi = [bm.verts.new((42, y, z)) for y, z in inn]; bm.faces.new(lo); bm.faces.new(hi); n = len(inn)
    for i in range(n): bm.faces.new((lo[i], lo[(i + 1) % n], hi[(i + 1) % n], hi[i]))
    p._cut(bm); p.hole(46, 40, (50, 0, 0), 'x'); p.hole(40, 400, (0, 0, zw), 'y')
    p.cyl(58, 24, (62, 0, 0), 'x', 'paint_body', 2, 56); p.hole(41, 60, (62, 0, 0), 'x')
    for s in (-1, 1): p.tube(56, 40, 22, (0, s * 164, zw), 'y', 'paint_body', 2, 56); [p.bolt(8, c, 'y', s, 'cap', washer=False) for c in p.ring(6, 48, (0, s * 175, zw), 'y', 30)]
    p.box((128, 340, 18), (0, 0, zw - 54), 'paint_body', 3); [p.bolt(16, (sx * 46, sy * 156, zw - 45), 'z') for sx in (-1, 1) for sy in (-1, 1)]
    p.mark((-20, -150, 40))
    p = m.part('cover', explode=(-190, 0, 0)); p.ext(out, 5, (-55, 0, 0), 'x', 'clear', 1.2)
    for a in range(10, 171, 20): p.bolt(7, (-57.5, 151 * cos(rad(a)), 151 * sin(rad(a))), 'x', -1, 'cap', washer=False)
    for y in (-150, 150): p.bolt(7, (-57.5, y * .985, zw + 10), 'x', -1, 'cap', washer=False)
    p.mark((-58, 60, 110))
    p = m.part('wheel', (0, 0, 0), explode=(-96, 0, 0))
    N = 46; pts = []
    for i in range(N):
        a = 360 / N * i
        for da, r_ in ((-2.5, W - 6), (-1.3, W + 4), (1.3, W + 4), (2.5, W - 6)): pts.append((r_ * cos(rad(a + da)), r_ * sin(rad(a + da))))
    p.ext(pts, 42, (0, 0, 0), 'x', 'bronze', .8); p.hole(92, 90, (0, 0, 0), 'x', n=72)
    p.lathe([(24, -28), (44, -28), (48, -9), (88, -9), (92, -20), (92, 20), (88, 9), (48, 9), (44, 28), (24, 28)], (0, 0, 0), 'x', 'cast_iron', 72, b=1)
    for c in p.ring(8, 98, (-21, 0, 0), 'x'): p.bolt(7, c, 'x', -1)
    p.mark((-22, -76, 78))
    p = m.part('worm', (0, 0, zw), explode=(-96, 0, -20))
    p.cyl(21, 400, (0, -30, zw), 'y', 'steel_bright', 1.2, 48); p.cyl(24, 176, (0, 0, zw), 'y', 'steel', 1, 48)
    p.sweep([(27 * cos(t / 10 * 2 * pi), -80 + t * 2.0, zw + 27 * sin(t / 10 * 2 * pi)) for t in range(0, 81)], 7.2, 'steel_bright', 8, res=2)
    p.sweep([(27 * cos(t / 10 * 2 * pi + pi), -80 + t * 2.0, zw + 27 * sin(t / 10 * 2 * pi + pi)) for t in range(0, 81)], 7.2, 'steel_bright', 8, res=2)
    p.box((6, 50, 7), (0, -200, zw + 20.4), 'steel', .5); p.mark((-26, -40, zw + 8))
    p = m.part('bearing', explode=(-96, 0, -20))
    for s in (-1, 1): p.tube(39.6, 33, 26, (0, s * 126, zw), 'y', 'steel_bright', .8, 48); p.tube(28, 21.4, 26, (0, s * 126, zw), 'y', 'steel_bright', .8, 48); [p.cyl(4.6, 22, c, 'y', 'steel', .6, 16) for c in p.ring(12, 30.6, (0, s * 126, zw), 'y')]
    p.mark((-32, -132, zw + 24))
    p = m.part('seal', explode=(0, -84, 0)); p.tube(38, 21.6, 10, (0, -182, zw), 'y', 'rubber', 1.4, 48); p.tube(38.6, 34, 11, (0, -182, zw), 'y', 'steel', .5, 48); p.mark((-24, -188, zw + 18))
    p = m.part('oil', explode=(-60, 0, 0))
    lv = -92; oi = [(-144, lv), (-144, zw + 22), (-136, zw - 36), (136, zw - 36), (144, zw + 22), (144, lv)]; p.ext(oi, 92, (-5, 0, 0), 'x', 'oil', .4); p.mark((-52, 100, -120))
    p = m.part('gauge', explode=(0, -84, 0)); p.cyl(17, 10, (-10, -163, lv - 4), 'y', 'brass', 1, 6); p.cyl(12, 11, (-10, -164, lv - 4), 'y', 'clear', .6, 32); p.cyl(11.6, 6, (-10, -164, lv - 4), 'y', 'oil', .4, 32); p.cyl(11, 14, (30, -152, zw - 24), 'y', 'zinc', 1, 6); p.cyl(12, 20, (-6, 40, 160), 'z', 'plastic_black', 2, 28); p.mark((-10, -170, lv - 4))
    p = m.part('shaft', explode=(70, 0, 0)); p.cyl(24, 330, (120, 0, 0), 'x', 'steel_bright', 1.4, 48); p.mark((284, 0, 10))
    # sheave: undercut grooves for five ropes, painted rims
    p = m.part('sheave', (190, 0, 0), explode=(190, 0, 0)); R, n, pit = 236, 5, 19; x0 = 190 - pit * n / 2; pr = [(200, x0 - 8), (R + 4, x0 - 8)]
    for i in range(n): c = x0 + pit * (i + .5); pr += [(R + 2, c - 8), (R - 9, c - 4.4), (R - 12, c - 2), (R - 12, c + 2), (R - 9, c + 4.4), (R + 2, c + 8)]
    p.lathe(pr + [(R + 4, x0 + pit * n + 8), (200, x0 + pit * n + 8)], (0, 0, 0), 'x', 'steel', 120, b=.4, sharp=24)
    p.lathe([(24, 150), (56, 150), (60, 182), (198, 182), (200, x0 - 8), (212, x0 - 8), (212, x0 + pit * n + 8), (200, x0 + pit * n + 8), (198, 198), (60, 198), (56, 236), (24, 236)], (0, 0, 0), 'x', 'paint_yellow', 96, b=1.4)
    for c in p.ring(6, 128, (190, 0, 0), 'x', 30): p.hole(30, 60, c, 'x', n=40)
    p.mark((x0 - 8, -150, 160))
    p = m.part('rope', explode=(190, 0, 0))
    for i in range(n):
        x = x0 + pit * (i + .5); r_ = R - 4
        p.sweep([(x, -r_, -330), (x, -r_, -40)] + [(x, r_ * cos(rad(a)), r_ * sin(rad(a))) for a in range(180, -1, -9)] + [(x, r_, -40), (x, r_, -330)], 5.6, 'rope', 12, res=2)
    p.mark((x0 + 8, -232, -250))
    m.clip('work', 6, {'worm': [(0, *STILL), (.4, *STILL), (5.4, (0, 0, 0), ((0, 1, 0), 2880)), (6, (0, 0, 0), ((0, 1, 0), 2880))], 'wheel': [(0, *STILL), (.4, *STILL), (5.4, (0, 0, 0), ((1, 0, 0), -125.2)), (6, (0, 0, 0), ((1, 0, 0), -125.2))],
                       'sheave': [(0, *STILL), (.4, *STILL), (5.4, (0, 0, 0), ((1, 0, 0), -125.2)), (6, (0, 0, 0), ((1, 0, 0), -125.2))]})
    # low oil: the worm no longer dips in it and the bronze wheel wears
    lo_, bz = .45, zw - 36; tr_ = m.clips['work'][1]
    m.clip('fault', 6, tr_ | {'oil': hold((0, None, None, (1, 1, 1)), (.6, None, None, (1, 1, 1)), (2.2, (0, 0, bz * (1 - lo_)), None, (1, 1, lo_)), (6, (0, 0, bz * (1 - lo_)), None, (1, 1, lo_)))})
    return m
