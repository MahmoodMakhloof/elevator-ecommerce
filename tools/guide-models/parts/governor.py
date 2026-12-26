"""Overspeed governor: weights fly out, the switch opens first, then the jaw holds the rope. Tension weight below."""
from parts._common import *


def build():
    m = Model('governor'); m.camera(az=-62, el=13)
    zt = -300
    p = m.part('stand', explode=(0, 70, 0))
    p.box((250, 110, 10), (0, 10, -152), 'paint_dark', 1.6); p.ext([(-70, -147), (70, -147), (30, 0)] + arc(0, 0, 30, 0, 180, 10) + [(-30, 0)], 10, (0, 40, 0), 'y', 'paint_dark', 1.6)
    for x in (-108, 108): p.bolt(12, (x, -20, -147), 'z')
    p.box((40, 20, 12), (0, 10, -152), 'paint_dark', 1); p.mark((60, 34, -110))
    p = m.part('wheel', (0, 0, 0), explode=(0, 0, 0))
    p.lathe([(12, -14), (26, -14), (28, -5), (100, -5), (104, -12), (121, -12), (113, -4), (113, 4), (121, 12), (104, 12), (100, 5), (28, 5), (26, 14), (12, 14)], (0, 14, 0), 'y', 'cast_iron', 96, b=.8)
    p.cyl(12, 90, (0, 22, 0), 'y', 'steel_bright', 1, 32); p.nut(16, (0, -25, 0), 'y')
    for a in (45, 135, 225, 315): p.hole(17, 40, (66 * cos(rad(a)), 14, 66 * sin(rad(a))), 'y')
    p.mark((82, 2, 82))
    for k, s in (('weight', 1), ('weight_b', -1)):
        pv = (s * 62, -8, s * 30); p = m.part(k, pv, explode=(s * 34, -90, 0), parent='wheel')
        pts = [(58, 34), (66, 36), (72, 24), (68, -10), (56, -44), (36, -66), (18, -72), (16, -58), (34, -48), (48, -20), (52, 12)]
        p.ext([(s * x, s * z) for x, z in pts][::-1], 13, (0, -9, 0), 'y', 'steel', 1.4); p.cyl(5, 22, (pv[0], -9, pv[2]), 'y', 'steel_bright', .6, 20); p.nut(8, (pv[0], -20, pv[2]), 'y'); p.mark((s * 50, -16, s * -36))
    p = m.part('spring', explode=(0, -128, 0), parent='wheel'); p.spring(6.4, 1.3, 70, 13, (0, -17, 0), 'x', 'steel'); p.cyl(2.4, 108, (0, -17, 0), 'x', 'steel_bright', .4, 16); p.nut(5, (42, -17, 0), 'x'); p.nut(5, (-42, -17, 0), 'x')
    p.cyl(5.4, 4, (54, -17, 9), 'y', 'solder', 1, 20); p.sweep([(44, -20, 2), (50, -22, 6), (54, -19, 9), (48, -20, 4)], .7, 'steel', 6); p.mark((0, -23, 4))
    p = m.part('ratchet', explode=(0, 60, 0)); T = 24; pts = []
    for i in range(T): a = 360 / T * i; pts += [(46 * cos(rad(a)), 46 * sin(rad(a))), (40 * cos(rad(a + 1)), 40 * sin(rad(a + 1)))]
    p.ext(pts, 7, (0, 28, 0), 'y', 'steel', .3); p.mark((40, 26, 22))
    p = m.part('switch', explode=(96, 0, 0)); p.box((8, 60, 60), (158, 14, 20), 'galvanized', 1)
    p.box((30, 30, 58), (140, 8, 24), 'plastic_yellow', 2.4); p.box((31, 31, 9), (140, 8, 52), 'plastic_black', 1); p.sweep([(142, 8, -6), (142, 8, -30), (148, 8, -80), (150, 10, -146)], 3.4, 'wire_black', 10)
    p.box((10, 10, 150), (160, 34, -70), 'galvanized', .8); p.mark((140, -8, 34))
    p = m.part('trip', (126, 8, 40), explode=(70, -40, 0)); p.ext([(128, 36), (128, 44), (112, 47), (111, 41)][::-1], 6, (0, 8, 0), 'y', 'plastic_red', .8); p.cyl(3, 14, (127, 8, 40), 'y', 'steel', .4, 16); p.mark((117, 4, 45))
    p = m.part('jaw', (-150, 14, -60), explode=(-90, 0, 0)); p.ext([(-158, -52), (-140, -52), (-125, -70), (-125, -96), (-134, -98), (-146, -84), (-160, -68)][::-1], 18, (0, 14, 0), 'y', 'steel', 1.4); p.cyl(6, 34, (-150, 14, -60), 'y', 'steel_bright', .8, 20)
    p.box((22, 40, 90), (-168, 14, -100), 'paint_dark', 1.6); p.mark((-140, 4, -72))
    p = m.part('anvil', explode=(-20, 0, 0)); p.box((13, 22, 40), (-101, 14, -84), 'steel', 1); p.mark((-100, 2, -96))
    p = m.part('rope')
    r_ = 117; p.sweep([(-r_, 14, zt)] + [(-r_, 14, -30)] + [(r_ * cos(rad(a)), 14, r_ * sin(rad(a))) for a in range(180, -1, -9)] + [(r_, 14, -30), (r_, 14, zt)] + [(r_ * cos(rad(a)), 14, zt + r_ * sin(rad(a))) for a in range(-9, -172, -9)], 4.2, 'rope', 12, res=2, closed=True); p.mark((r_, 9, -190))
    p = m.part('tension', explode=(0, -40, -60))
    p.lathe([(12, -12), (24, -12), (26, -4), (100, -4), (104, -11), (121, -11), (113, -4), (113, 4), (121, 11), (104, 11), (100, 4), (26, 4), (24, 12), (12, 12)], (0, 14, zt), 'y', 'cast_iron', 96, b=.8); p.cyl(11, 70, (0, 14, zt), 'y', 'steel_bright', 1, 32)
    p.ext([(-24, zt + 14), (186, zt + 24), (186, zt - 4), (-24, zt - 16)][::-1], 9, (0, -14, 0), 'y', 'paint_dark', 1.4); p.nut(15, (0, -22, zt), 'y'); p.mark((60, -20, zt + 4))
    p = m.part('mass', explode=(70, -40, -60)); p.box((64, 62, 100), (176, 12, zt - 26), 'cast_iron', 3); p.bolt(14, (176, -19, zt - 4), 'y', -1); p.mark((186, -20, zt - 46))
    p = m.part('slack', explode=(-60, -40, -60)); p.box((26, 26, 50), (-152, -4, zt - 70), 'plastic_yellow', 2); p.box((27, 27, 8), (-152, -4, zt - 46), 'plastic_black', 1); p.ext([(-140, zt - 44), (-118, zt - 34), (-119, zt - 28), (-142, zt - 38)][::-1], 6, (0, -14, 0), 'y', 'plastic_red', .8); p.box((6, 30, 90), (-168, 0, zt - 76), 'galvanized', .8); p.mark((-152, -18, zt - 72))
    ax = (0, 1, 0)
    # one turn at rated speed, then faster and faster until it is held
    spin = [(0, *STILL), (2.6, (0, 0, 0), (ax, 330)), (4.3, (0, 0, 0), (ax, 900)), (4.8, (0, 0, 0), (ax, 990)), (7, (0, 0, 0), (ax, 990))]
    m.clip('work', 7, {'weight': [(0, *STILL), (2.6, *STILL), (3.9, (0, 0, 0), (ax, 13)), (7, (0, 0, 0), (ax, 13))], 'weight_b': [(0, *STILL), (2.6, *STILL), (3.9, (0, 0, 0), (ax, 13)), (7, (0, 0, 0), (ax, 13))],
                       'wheel': spin, 'trip': [(0, *STILL), (3.5, *STILL), (3.62, (0, 0, 0), (ax, -38)), (7, (0, 0, 0), (ax, -38))], 'switch': glow((0, 0), (3.6, 1), (7, 1)), 'jaw': [(0, *STILL), (4.2, *STILL), (4.5, (0, 0, 0), (ax, -17)), (7, (0, 0, 0), (ax, -17))], 'rope': glow((0, 0), (4.5, .5), (7, .5))})
    # a stretched rope: the weight reaches the slack switch
    dn = hold((0,), (.8,), (2.6, (0, 0, -34)), (5, (0, 0, -34)))
    m.clip('fault', 5, {'tension': dn, 'mass': dn, 'slack': glow((0, 0), (2.2, 1), (5, 1))})
    return m
