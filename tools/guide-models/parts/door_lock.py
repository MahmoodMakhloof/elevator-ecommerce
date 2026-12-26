"""Landing door lock: bolt, its spring, the roller that withdraws it, and the contact that only closes on a locked bolt."""
from parts._common import *


def build():
    m = Model('door-lock'); m.camera(az=-64, el=14); m.ghost = ['cover']
    p = m.part('case', explode=(0, 40, 0)); p.box((78, 40, 220), (0, 0, 0), 'paint_grey', 3); p.cutbox((70, 40, 212), (0, -6, 0)); p.cutbox((30, 22, 22), (38, -2, -10)); p.cutbox((30, 24, 50), (-38, -4, 44))
    for z in (-100, 100): p.box((78, 6, 34), (0, 17, z * 1.18), 'paint_grey', 2); p.hole(5, 30, (0, 17, z * 1.22), 'y')
    p.mark((-38, 8, -60))
    p = m.part('cover', explode=(0, -120, 0)); p.box((78, 3, 220), (0, -21.6, 0), 'clear', 1); [p.bolt(5, (sx * 32, -23, sz * 102), 'y', -1, 'pan', washer=False) for sx in (-1, 1) for sz in (-1, 1)]; p.mark((24, -23, 92))
    piv = (-14, -2, 44)
    p = m.part('roller', piv, explode=(-60, -30, 0))
    p.ext([(-20, 52), (-8, 38), (-60, 12), (-68, 24)][::-1], 8, (0, -8, 0), 'y', 'steel', 1.6); p.cyl(8, 26, piv, 'y', 'steel_bright', 1, 28); p.cyl(15, 18, (-66, -6, 16), 'y', 'rubber', 1.6, 44); p.cyl(5, 30, (-66, -6, 16), 'y', 'steel_bright', .8, 22)
    p.ext([(-20, 46), (-8, 46), (-10, -2), (-16, -2)][::-1], 7, (0, 2, 0), 'y', 'steel', 1.4); p.mark((-66, -16, 16))
    p = m.part('bolt', explode=(0, -50, 0)); p.box((84, 17, 17), (28, -2, -10), 'steel_bright', 1.6); p.cyl(4, 20, (-10, -2, 1), 'y', 'steel', .6, 18); p.mark((58, -11, -10))
    p = m.part('spring', (-35, -2, -10), explode=(-14, -50, 0)); p.spring(6.4, 1.2, 21, 5.5, (-24.5, -2, -10), 'x', 'steel'); p.mark((-24, -9, -10))
    p = m.part('bridge', explode=(0, -50, -34)); p.box((16, 14, 22), (12, -2, -29), 'plastic_black', 1); p.box((40, 9, 2.4), (12, -2, -41), 'copper_plain', .3); [p.cyl(3.4, 2, (12 + s * 16, -2, -42.8), 'z', 'silver', .4, 22) for s in (-1, 1)]; p.mark((12, -10, -38))
    p = m.part('contact', explode=(0, -50, -62)); p.box((60, 24, 20), (12, 0, -64), 'plastic_white', 1.2)
    for s in (-1, 1): p.ext([(12 + s * 16 - 4, -45.6), (12 + s * 16 + 4, -45.6), (12 + s * 16 + 4, -56), (12 + s * 16 - 4, -56)][::-1], 8, (0, -2, 0), 'y', 'brass', .4); p.cyl(3.4, 1.8, (12 + s * 16, -2, -45), 'z', 'silver', .4, 22); terminal(p, (12 + s * 16, -12.4, -65), 8)
    p.mark((32, -13, -60))
    p = m.part('wire', explode=(0, -50, -62))
    for s, c in ((-1, 'wire_red'), (1, 'wire_red')): p.sweep([(12 + s * 16, -15, -69), (12 + s * 16, -16, -80), (4 + s * 10, -10, -96), (0 + s * 6, -4, -120), (s * 5, 0, -150)], 2.2, c, 10)
    p.mark((0, -5, -118))
    p = m.part('key', (-16, -2, 84), explode=(-30, -60, 30)); p.cyl(9, 30, (-16, -8, 84), 'y', 'steel', 1, 32); p.ext([(-16 + 6.4 * cos(rad(a)), 84 + 6.4 * sin(rad(a))) for a in (90, 210, 330)], 14, (0, -30, 0), 'y', 'brass', .6); p.box((6, 6, 30), (-16, 4, 70), 'steel', 1); p.mark((-16, -37, 84))
    p = m.part('keeper', explode=(70, 0, 0)); p.box((40, 44, 220), (72, 0, 0), 'paint_light', 2.4); p.cutbox((30, 24, 24), (58, -2, -10)); p.mark((78, -22, 70))
    ang = -22  # roller pushed towards the case
    tr = lambda *f: [(t, (x, 0, 0), None) for t, x in f]
    B = ((0, 0), (1, 0), (1.9, -27), (4.4, -27), (5.4, 0), (7, 0))
    m.clip('work', 7, {'roller': [(0, *STILL), (1, *STILL), (1.9, (0, 0, 0), ((0, 1, 0), ang)), (4.4, (0, 0, 0), ((0, 1, 0), ang)), (5.4, *STILL), (7, *STILL)], 'bolt': tr(*B), 'bridge': tr(*B),
                       'spring': hold((0, None, None, (1, 1, 1)), (1, None, None, (1, 1, 1)), (1.9, None, None, (.42, 1, 1)), (4.4, None, None, (.42, 1, 1)), (5.4, None, None, (1, 1, 1)), (7, None, None, (1, 1, 1))),
                       'keeper': hold((0,), (2.1,), (2.9, (56, 0, 0)), (3.3, (56, 0, 0)), (4.1,), (7,)), 'contact': glow((0, .9), (1.1, 0), (5.35, .9), (7, .9)), 'wire': glow((0, .8), (1.1, 0), (5.35, .8), (7, .8))})
    # the bolt stops short: the bridge never reaches the contacts
    H = ((0, -27), (1, -27), (2, -9), (6, -9))
    m.clip('fault', 6, {'roller': [(0, (0, 0, 0), ((0, 1, 0), ang)), (1, (0, 0, 0), ((0, 1, 0), ang)), (2, (0, 0, 0), ((0, 1, 0), ang * .34)), (6, (0, 0, 0), ((0, 1, 0), ang * .34))], 'bolt': tr(*H), 'bridge': tr(*H), 'spring': hold((0, None, None, (.42, 1, 1)), (1, None, None, (.42, 1, 1)), (2, None, None, (.8, 1, 1)), (6, None, None, (.8, 1, 1))), 'contact': glow((0, 0), (6, 0)), 'wire': glow((0, 0), (6, 0))})
    return m
