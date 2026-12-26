"""Miniature circuit breaker with its side off: heat bends the strip, a short fires the coil, either trips it."""
from parts._common import *


def build():
    m = Model('breaker'); m.camera(az=-24, el=12); m.ghost = ['cover']
    # plane of the mechanism: y (front is -y) by z; the case is 18 wide in x
    out = [(34, -43), (34, 43), (4, 43), (4, 36), (-12, 36), (-12, 23), (-28, 23), (-28, -23), (-12, -23), (-12, -36), (4, -36), (4, -43)]
    p = m.part('case')
    p.ext(out, 17.5, (0, 0, 0), 'x', 'plastic_light', 1); p.cutbox((17.5, 58, 40), (2, 4, 0)); p.cutbox((17.5, 26, 80), (2, 18, 0)); p.cutbox((17.5, 14, 66), (2, -2, 0)); p.cutbox((30, 9, 20), (0, -28, 0))
    p.cutbox((30, 8, 36), (0, 36, 0)); p.mark((-5, 30, 0))
    p = m.part('cover', explode=(8, 104, 0))
    p.ext(out, 1.6, (9.6, 0, 0), 'x', 'clear', .5); p.text('C16', 9, (10.5, 6, 6), 'x'); p.text('6000 A', 5, (10.5, 6, -6), 'x'); p.mark((10.4, 20, 26))
    p = m.part('toggle', (0, -20, 0), explode=(0, -24, 0))
    p.cyl(8, 9, (1, -20, 0), 'x', 'plastic_blue', .6); p.ext([(-22, -4.5), (-22, 4.5), (-36, 3.4), (-36, -3.4)], 9, (1, 0, 0), 'x', 'plastic_blue', 1, r=(0, 0, 0)); p.cyl(1.6, 14, (1, -20, 0), 'x', 'steel', .2, 16); p.mark((5.5, -33, 0))
    p = m.part('latch', (0, -8, -2), explode=(12, -4, 0))
    p.ext([(-14, 0), (-10, 4), (0, 3), (3, -3), (0, -9), (-5, -6), (-10, -4)][::-1], 3, (3, 0, 0), 'x', 'steel', .4); p.cyl(1.4, 12, (2, -8, -1), 'x', 'steel_bright', .2, 16); p.spring(1.8, .4, 9, 7, (1, -6, 7), 'z', 'steel'); p.mark((4.6, -8, 0))
    p = m.part('arm', (0, -2, -10), explode=(12, 2, 0))
    p.ext([(-3.6, -11.5), (-.6, -11.5), (9, 7), (9, 11), (6, 11), (-3.6, -8)][::-1], 3.4, (0, 0, 0), 'x', 'copper_plain', .5); p.cyl(1.4, 12, (1, -2, -9.6), 'x', 'steel_bright', .2, 16); p.box((3.6, 2.4, 4.4), (0, 9.4, 9.4), 'silver', .3); p.mark((1.8, 4, 0))
    p = m.part('fixed', explode=(12, 14, 4))
    p.ext([(11.4, 5), (13, 5), (13, 21), (4, 21), (4, 19.6), (11.4, 19.6)], 5, (0, 0, 0), 'x', 'copper_plain', .3); p.box((3.6, 1.6, 4.4), (0, 10.8, 9.4), 'silver', .3); p.mark((2.6, 12, 15))
    p = m.part('magnet', explode=(10, 8, 34))
    c = V((0, 14, 28)); pts = [(6.2 * cos(2 * pi * t / 16), 14 + (t / 16) * 0 - 9 + t * .19, 28 + 6.2 * sin(2 * pi * t / 16)) for t in range(0, 97)]
    p.sweep(pts, 1.25, 'copper_plain', 10, straight=True); p.cyl(4.4, 17, (0, 14, 28), 'y', 'plastic_white', .4); p.mark((6.8, 14, 30))
    p = m.part('plunger', explode=(10, -12, 34)); p.cyl(3, 12, (0, 5, 28), 'y', 'steel_bright', .5, 24); p.cyl(1, 12, (0, -5, 28), 'y', 'steel_bright', .2, 14); p.mark((3, 2, 28))
    p = m.part('bimetal', (0, 6, -33), explode=(10, 0, -30))
    p.box((4.6, .8, 26), (0, 5.4, -20), 'brass', .1); p.box((4.6, .8, 26), (0, 6.2, -20), 'steel', .1); p.box((6, 5, 4), (0, 6.6, -33), 'copper_plain', .5); p.cyl(1.2, 5, (0, 3.4, -9), 'y', 'brass', .2, 14); p.mark((2.5, 5, -20))
    p = m.part('chute', explode=(10, 34, 0))
    for i in range(9): p.ext([(17, -14 + i * 2.5), (31, -14 + i * 2.5), (31, -13.1 + i * 2.5), (17, -13.1 + i * 2.5)], 13, (0, 0, 0), 'x', 'steel_dark', .1)
    for x in (-7, 7): p.box((.9, 16, 25), (x, 24.4, -3.6), 'paper', .1)
    p.mark((7.4, 25, -4))
    p = m.part('wire', explode=(18, 0, 0))
    p.sweep([(0, 6, -31), (2, 0, -28), (3, -4, -20), (0, -2, -12)], 1.1, 'copper', 8); p.sweep([(0, 7, 34), (0, 10, 38), (0, 14, 37)], 1.2, 'copper_plain', 8); p.sweep([(0, 11, -34), (0, 20, -33), (0, 24, -20), (0, 24, -17)], 1, 'copper_plain', 8)
    for k, s in (('clamp', 1), ('clamp_b', -1)):
        p = m.part(k, explode=(10, 34, s * 26)); p.box((11, 11, 9), (0, 11, s * 38.2), 'zinc', .8); p.cutbox((8, 16, 5), (0, 11, s * 38.2)); p.cyl(3.4, 5, (0, 11, s * 44.5), 'z', 'zinc', .4, 24); p.box((5.4, .9, 1), (0, 11, s * 47), 'print_black', 0); p.mark((5.5, 8, s * 39))
    # normal → overload (slow bend) → reset → short circuit (coil) → reset
    off = ((0, 0, 0), ((1, 0, 0), 52)); op = ((0, 0, 0), ((1, 0, 0), -17)); lt = ((0, 0, 0), ((1, 0, 0), 24)); bend = ((0, 0, 0), ((1, 0, 0), 7))
    m.clip('work', 9, {
        'toggle': [(0, *STILL), (3, *STILL), (3.12, *off), (4.2, *off), (4.6, *STILL), (6, *STILL), (6.08, *off), (8, *off), (8.5, *STILL), (9, *STILL)],
        'arm': [(0, *STILL), (3, *STILL), (3.08, *op), (4.2, *op), (4.6, *STILL), (6, *STILL), (6.06, *op), (8, *op), (8.5, *STILL), (9, *STILL)],
        'latch': [(0, *STILL), (2.94, *STILL), (3.04, *lt), (4.2, *lt), (4.6, *STILL), (5.96, *STILL), (6.03, *lt), (8, *lt), (8.5, *STILL), (9, *STILL)],
        'bimetal': [(0, *STILL, None, 0), (1, *STILL, None, 0), (3, *bend, None, .9), (4.2, *bend, None, .4), (4.8, *STILL, None, 0), (9, *STILL, None, 0)],
        'plunger': hold((0,), (5.9,), (5.98, (0, -9, 0)), (6.4, (0, -9, 0)), (6.7,), (9,)),
        'magnet': glow((0, 0), (5.92, 1), (6.3, 0), (9, 0)), 'chute': glow((0, 0), (6.05, 1), (6.5, 0), (9, 0))})
    return m
