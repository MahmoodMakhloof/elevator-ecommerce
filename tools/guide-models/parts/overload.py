"""Thermal overload relay: three heaters bend three strips, the slider trips the control contact."""
from parts._common import *


def build():
    m = Model('overload'); m.camera(az=-60, el=18); m.ghost = ['case']
    X = (-14, 0, 14)
    p = m.part('back', explode=(0, 62, 0)); p.box((46, 6, 60), (0, 22, 0), 'plastic_dark', 1.4); p.mark((-23, 22, 20))
    p = m.part('case', explode=(-66, -58, -8))
    p.box((46, 46, 66), (0, -4, 0), 'plastic_grey', 2); p.cutbox((41, 46, 60), (0, 0, 0)); p.cutbox((9.4, 6, 9.4), (-14, -27, 19)); p.cutbox((9.4, 6, 9.4), (0, -27, 19))
    p.text('95  96  NC', 3.2, (-10, -27.2, -4), '-y'); p.text('97  98  NO', 3.2, (11, -27.2, -4), '-y'); p.text('RESET', 2.8, (-14, -27.2, 11), '-y'); p.text('STOP', 2.8, (0, -27.2, 11), '-y')
    for i, t in enumerate(('T1', 'T2', 'T3')): p.text(t, 3.4, (X[i], -27.2, -29.5), '-y')
    p.mark((23, -14, -14))
    p = m.part('dial', explode=(-66, -86, -8))
    p.cyl(7.6, 5, (14, -28.6, 19), 'y', 'plastic_yellow', .8, 40); p.box((1.6, 1.4, 12), (14, -31.4, 19), 'plastic_black', .2)
    for i, t in enumerate(('12', '14', '16', '18')):
        a = rad(210 - i * 80); p.text(t, 2.6, (14 + 10.4 * cos(a), -27.2, 19 + 10.4 * sin(a)), '-y')
    p = m.part('reset', explode=(-66, -86, -8)); p.box((8.4, 9, 8.4), (-14, -27.5, 19), 'plastic_blue', .8); p.mark((-14, -32, 19))
    p = m.part('test', explode=(-66, -86, -8)); p.box((8.4, 9, 8.4), (0, -27.5, 19), 'plastic_red', .8); p.mark((0, -32, 19))
    p = m.part('prong', explode=(0, 0, 40))
    for x in X: p.ext([(-2, 20), (.4, 20), (.4, 50), (-2, 50)], 7, (x, 0, 0), 'x', 'copper_plain', .5)
    p.mark((14, -2, 46))
    for i, x in enumerate(X):
        q = m.part(f'heater_{i}', (x, 6, -20), explode=(0, 0, 0))
        q.box((6.4, .7, 40), (x, 6, 0), 'brass', .1); q.box((6.4, .7, 40), (x, 6.7, 0), 'steel', .1)
        k = [(x + 4.6 * cos(2 * pi * t / 10), 6.35 + 2.6 * sin(2 * pi * t / 10), -15 + t * .52) for t in range(0, 56)]
        q.sweep(k, .75, 'copper', 8, straight=True); q.mark((x, 3, 4))
    p = m.part('slider', explode=(0, 0, 22)); p.box((40, 5, 3), (0, 10.4, 21.5), 'plastic_white', .5)
    for x in X: p.box((3, 9, 5), (x - 5.4, 8.6, 19.4), 'plastic_white', .4)
    p.mark((10, 8, 22))
    p = m.part('lever', (20, 2, 10), explode=(24, -6, 14)); p.ext([(1, 22), (4, 22), (4, 2), (12, -2), (11, -5), (1, 0)][::-1], 4, (18.4, 0, 0), 'x', 'steel', .4); p.cyl(1.3, 7, (18.4, 2.4, 4), 'x', 'steel_bright', .2, 16); p.mark((20.4, 2.5, 14))
    p = m.part('nc', explode=(24, -22, -6)); p.box((4, .6, 18), (12, -12, -12), 'brass', .1); p.cyl(1.9, 1.2, (12, -11.4, -5), 'y', 'silver', .3, 20); p.box((4, .6, 14), (12, -9, -9), 'brass', .1); p.cyl(1.9, 1.2, (12, -9.6, -5), 'y', 'silver', .3, 20); p.mark((12, -12.4, -9))
    p = m.part('terminals', explode=(0, -8, -34)); p.box((44, 17, 13), (0, -8, -39.4), 'plastic_dark', 1)
    for x in X: terminal(p, (x, -16.6, -39.4), 8)
    p.mark((14, -17, -40))
    T = (0, 1, 3.4, 3.5, 5.2, 6, 7)
    bend = ((0, 0, 0), ((1, 0, 0), -7))
    clip = {f'heater_{i}': [(0, *STILL, None, 0), (1, *STILL, None, .25), (3.4, *bend, None, 1), (5, *bend, None, .3), (6, *STILL, None, 0), (7, *STILL, None, 0)] for i in range(3)}
    clip |= {'slider': hold((0,), (1,), (3.4, (5, 0, 0)), (5, (5, 0, 0)), (6,), (7,)), 'lever': [(0, *STILL), (3.3, *STILL), (3.42, (0, 0, 0), ((1, 0, 0), 14)), (6, (0, 0, 0), ((1, 0, 0), 14)), (6.3, *STILL), (7, *STILL)],
             'nc': glow((0, .8), (3.45, 0), (6.35, .8), (7, .8)), 'reset': hold((0,), (6,), (6.2, (0, 3, 0)), (6.5,), (7,))}
    m.clip('work', 7, clip)
    # one phase lost: the other two carry its share and bend sooner
    two = {f'heater_{i}': [(0, *STILL, None, 0), (.6, *STILL, None, .5), (2.2, *bend, None, 1), (3.6, *bend, None, .3), (5, *STILL, None, 0), (6, *STILL, None, 0)] for i in (0, 2)}
    m.clip('fault', 6, two | {'slider': hold((0,), (.6,), (2.2, (5, 0, 0)), (3.6, (5, 0, 0)), (5,), (6,)), 'lever': [(0, *STILL), (2.1, *STILL), (2.22, (0, 0, 0), ((1, 0, 0), 14)), (6, (0, 0, 0), ((1, 0, 0), 14))], 'nc': glow((0, .8), (2.25, 0), (6, 0))})
    return m
