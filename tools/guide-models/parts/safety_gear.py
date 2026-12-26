"""Safety gear on its guide rail: the governor rope lifts the wedges, and they lock the car to the rail."""
from parts._common import *
from parts.sensors import t_rail


def build():
    m = Model('safety-gear'); m.camera(az=-58, el=15); m.ghost = ['plate']
    p = m.part('rail'); t_rail(p, 480, 0, 0, 60); p.mark((0, 6, 200))
    p = m.part('block', explode=(0, 0, 0))
    p.box((190, 74, 26), (0, 14, 104), 'cast_iron', 3); p.cutbox((26, 74, 60), (0, 26, 104))
    p.box((190, 74, 22), (0, 14, -106), 'cast_iron', 3); p.cutbox((26, 74, 60), (0, 26, -106))
    for s in (-1, 1): p.ext([(s * 95, -96), (s * 66, -96), (s * 47, 92), (s * 95, 92)][::s], 74, (0, 14, 0), 'y', 'cast_iron', 2)
    p.mark((82, -23, -60))
    p = m.part('plate', explode=(0, -120, 0)); p.box((190, 5, 236), (0, -26, 0), 'clear', 1); [p.bolt(9, (sx * 82, -29, sz * 104), 'y', -1) for sx in (-1, 1) for sz in (-1, 1)]; p.mark((-70, -29, 90))
    for k, s in (('wedge', -1), ('wedge_b', 1)):
        p = m.part(k, explode=(s * 6, -78, -30))
        p.ext([(s * 14, -92), (s * 53, -92), (s * 43, 8), (s * 14, 8)][::-s], 48, (0, 8, 0), 'y', 'steel', 1.4)
        p.small = True
        for i in range(17): p.box((1, 47, 2.6), (s * 13.7, 8, -87 + i * 5.6), 'steel_bright', .3)
        p.small = False; p.mark((s * 32, -17, -40))
    p = m.part('roller', explode=(0, 40, 0))
    for s in (-1, 1):
        for i in range(8): t = i / 7; p.cyl(3.4, 44, (s * (61.5 - 13.6 * t), 12, -84 + 128 * t), 'y', 'steel_bright', .4, 18)
    p.mark((-54, -10, 10))
    p = m.part('spring', explode=(-70, 0, 0))
    for i in range(7): p.lathe([(12, -3.4), (30, .6), (30, 3.4), (12, -.6)], (-104 - i * 5.8, 14, 20), 'x', 'steel_dark', 48, b=.3)
    p.cyl(10, 66, (-120, 14, 20), 'x', 'steel', .8, 28); p.nut(16, (-152, 14, 20), 'x'); p.mark((-122, -14, 34))
    p = m.part('bar', (0, -44, -132), explode=(0, -60, -50)); p.box((108, 14, 10), (0, -34, -112), 'steel', 1.2); [p.cyl(6, 34, (s * 34, -18, -98), 'z', 'steel_bright', .6, 20) for s in (-1, 1)]; p.box((14, 14, 30), (0, -34, -112), 'steel', 1.2); p.mark((44, -41, -112))
    p = m.part('lever', (150, -34, -112), explode=(60, -60, -50)); p.ext([(44, -119), (150, -119)] + arc(150, -112, 9, -80, 80, 6) + [(150, -105), (44, -105)], 9, (0, -44, 0), 'y', 'paint_red', 1.4); p.cyl(6, 30, (150, -40, -112), 'y', 'steel_bright', .6, 20); p.box((34, 40, 30), (168, -14, -112), 'paint_dark', 2); p.mark((112, -49, -110))
    p = m.part('rod', explode=(0, -60, 40)); p.cyl(4.4, 320, (96, -56, 54), 'z', 'steel_bright', .5, 20); p.nut(8, (96, -56, -98), 'z'); p.nut(8, (96, -56, -124), 'z'); p.box((26, 14, 36), (96, -56, 206), 'zinc', 1.4); p.mark((96, -62, 120))
    p = m.part('rope', explode=(0, -60, 40)); p.sweep([(112, -56, -230), (112, -56, 230)], 4.4, 'rope', 12, straight=True); p.mark((112, -61, -190))
    p = m.part('switch', explode=(90, 0, 0)); p.box((30, 30, 60), (196, -44, -60), 'plastic_yellow', 2.4); p.box((31, 31, 9), (196, -44, -32), 'plastic_black', 1); p.ext([(182, -88), (166, -100), (162, -96), (180, -82)][::-1], 6, (0, -44, 0), 'y', 'plastic_red', .8); p.mark((196, -60, -60))
    up = 74; t = (0, 1.2, 2.6, 4.8, 6)
    w = lambda s: hold((0,), (1.2,), (2.6, (-s * 1.0, 0, up)), (4.8, (-s * 1.0, 0, up)), (5.8,), (6,))
    m.clip('work', 6, {'wedge': w(-1), 'wedge_b': w(1), 'bar': hold((0,), (1.2,), (2.6, (0, 0, up)), (4.8, (0, 0, up)), (5.8,), (6,)), 'lever': [(0, *STILL), (1.2, *STILL), (2.6, (0, 0, 0), ((0, 1, 0), 35)), (4.8, (0, 0, 0), ((0, 1, 0), 35)), (5.8, *STILL), (6, *STILL)],
                       'rod': hold((0,), (1.2,), (2.6, (0, 0, 40)), (4.8, (0, 0, 40)), (5.8,), (6,)), 'switch': glow((0, 0), (1.7, 1), (5.4, 0), (6, 0)), 'rail': glow((0, 0), (2.7, .4), (5, 0), (6, 0))})
    return m
