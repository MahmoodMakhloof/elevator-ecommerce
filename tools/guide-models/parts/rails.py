"""Guide rail, its joint and brackets, and the two ways a car is guided on it: sliding shoe and rollers."""
from parts._common import *
from parts.sensors import t_rail


def build():
    m = Model('rails'); m.camera(az=-27, el=17)
    p = m.part('rail'); t_rail(p, 418, 211, 0, 0); p.mark((0, -54, 390))
    p = m.part('rail_b', explode=(0, 0, -40)); t_rail(p, 330, -167, 0, 0); p.mark((0, -54, -300))
    p = m.part('joint', explode=(0, 90, 0)); p.box((86, 13, 230), (0, 15.4, 0), 'steel', 1.4); [p.bolt(12, (sx * 28, 22, z), 'y', 1) for sx in (-1, 1) for z in (-92, -56, 56, 92)]; p.mark((30, 24, 74))
    p = m.part('bolts', explode=(0, -40, 0)); [p.nut(12, (sx * 28, -5, z), 'y') for sx in (-1, 1) for z in (-92, -56, 56, 92)]; p.mark((28, -10, -56))
    p = m.part('bracket', explode=(0, 120, 0)); p.box((190, 12, 74), (0, 14.4, 300), 'galvanized', 1.4); [p.box((12, 120, 74), (sx * 89, 74, 300), 'galvanized', 1.4) for sx in (-1, 1)]; p.box((250, 12, 74), (0, 138, 300), 'galvanized', 1.4); [p.cyl(8, 60, (sx * 112, 160, 300), 'y', 'zinc', 1, 20) for sx in (-1, 1)]; [p.nut(16, (sx * 112, 127, 300), 'y') for sx in (-1, 1)]; p.mark((89, 60, 330))
    p = m.part('clip', explode=(0, -70, 0)); [(p.box((38, 13, 44), (sx * 47, -2, 300), 'galvanized', 2), p.bolt(12, (sx * 56, -8.5, 300), 'y', -1)) for sx in (-1, 1)]; p.mark((56, -18, 300))
    # sliding shoe with lining and oiler
    p = m.part('shoe', explode=(0, -120, 0)); p.box((92, 66, 150), (0, -52, 130), 'cast_iron', 3); p.cutbox((40, 66, 170), (0, -42, 130)); p.box((150, 14, 110), (0, -90, 130), 'cast_iron', 3); [p.bolt(14, (sx * 60, -97, 130 + sz * 34), 'y', -1) for sx in (-1, 1) for sz in (-1, 1)]; p.mark((-47, -50, 150))
    p = m.part('lining', explode=(0, -58, 0)); p.box((39, 58, 138), (0, -45, 130), 'plastic_green', 1); p.cutbox((17.4, 60, 150), (0, -36, 130)); p.mark((12, -46, 200))
    p = m.part('oiler', explode=(0, -120, 70)); p.box((76, 50, 44), (0, -64, 238), 'clear', 2.4); p.box((72, 46, 24), (0, -64, 229), 'oil', 1.4); p.box((80, 54, 6), (0, -64, 263), 'plastic_black', 1.4); p.mark((38, -64, 240))
    p = m.part('felt', explode=(0, -70, 70)); [p.box((9, 30, 16), (sx * 13.4, -36, 254), 'paper', 1) for sx in (-1, 1)]; p.box((36, 8, 16), (0, -58, 254), 'paper', 1); p.mark((-14, -50, 262))
    # roller guide on the lower length
    p = m.part('frame', explode=(0, -130, -30)); p.box((180, 14, 130), (0, -112, -170), 'paint_dark', 3); p.box((180, 60, 12), (0, -88, -232), 'paint_dark', 3); [p.bolt(14, (sx * 74, -119, -170 + sz * 46), 'y', -1) for sx in (-1, 1) for sz in (-1, 1)]; p.mark((74, -119, -186))
    p = m.part('rollers', explode=(0, -80, -30))
    for sx in (-1, 1): p.cyl(38, 20, (sx * 46.5, -34, -160), 'y', 'rubber', 3, 56); p.cyl(24, 21, (sx * 46.5, -34, -160), 'y', 'aluminium', 1.4, 48); p.bolt(12, (sx * 46.5, -45, -160), 'y', -1); p.box((14, 60, 30), (sx * 46.5, -74, -186), 'paint_dark', 2)
    p.cyl(30, 20, (0, -85.4, -140), 'x', 'rubber', 3, 56); p.cyl(19, 21, (0, -85.4, -140), 'x', 'aluminium', 1.4, 48)
    p.mark((46.5, -46, -134))
    p = m.part('spring', explode=(0, -100, -30)); [p.spring(9, 1.8, 40, 6, (sx * 72, -92, -196), 'z', 'steel') for sx in (-1, 1)]; p.mark((72, -102, -200))
    mv = hold((0,), (.6,), (2.8, (0, 0, 60)), (3.4, (0, 0, 60)), (5.6,), (6,))
    m.clip('work', 6, {k: mv for k in ('shoe', 'lining', 'oiler', 'felt', 'frame', 'spring')} | {'rollers': mv})
    # a dry rail: the car shakes as it goes and the lining wears
    dry = [(0, *STILL)] + [(.6 + i * .11, ((1.7 if i % 2 else -1.7), 0, 60 * i / 40), None) for i in range(41)] + [(5.2, (0, 0, 60), None), (6, (0, 0, 60), None)]
    m.clip('fault', 6, {k: dry for k in ('shoe', 'oiler', 'felt', 'frame', 'spring', 'rollers')} | {'lining': [(*f, None, min(1, i / 24)) for i, f in enumerate(dry)]})
    return m
