"""Plug-in relay in its socket: the coil tips the armature and the common contact changes sides."""
from parts._common import *


def build():
    m = Model('relay'); m.camera(az=-52, el=20); m.ghost = ['cover']
    p = m.part('socket', explode=(0, 0, -34))
    p.box((34, 62, 22), (0, 0, -13), 'plastic_dark', 1.6)
    for y in (-24, 24): p.box((34, 14, 16), (0, y * 1.02, -30), 'plastic_dark', 1.4)
    for y in (-25, 25):
        for x in (-11, 0, 11): p.box((8.6, 10, .6), (x, y, -1.9), 'plastic_black', 0); terminal(p, (x, y, -1.2), 6.4, 'z')
    p.text('A1  A2', 3.4, (0, -31.3, -8), '-y', 'print_white'); p.text('11 14 12', 3.4, (0, -31.3, -14), '-y', 'print_white')
    p.box((30, 22, 6), (0, 0, -35), 'plastic_dark', 1)
    p.mark((17, -20, -14))
    p = m.part('base')
    p.box((27, 21, 5), (0, 0, 2.5), 'plastic_black', .8)
    for x in (-9, 0, 9):
        for y in (-6, 6): p.box((4.6, .8, 9), (x, y, -4), 'silver', .15)
    p = m.part('coil', explode=(0, 0, 19))
    p.cyl(8.4, 1.2, (3, 0, 7.6), 'z', 'plastic_white', .3); p.cyl(8.4, 1.2, (3, 0, 26.4), 'z', 'plastic_white', .3)
    p.coil(7.6, 3.4, 17.4, (3, 0, 17), 'z', 'copper', .9, 48)
    p.tube(7.75, 7.5, 8, (3, 0, 17), 'z', 'plastic_yellow', .1); p.text('24V DC', 2.2, (3, -7.85, 17), '-y')
    p.cyl(3.3, 21, (3, 0, 17.4), 'z', 'steel', .4)
    p.mark((3, -7.6, 21))
    p = m.part('yoke', explode=(44, 0, 19))
    p.ext([(13.6, 5.2), (13.6, 28.6), (12, 28.6), (12, 6.8), (-2, 6.8), (-2, 5.2)][::-1], 15, (0, 0, 0), 'y', 'steel_dark', .3)
    p.mark((13, -6, 18))
    p = m.part('armature', (12.8, 0, 28.8), explode=(0, 0, 42))
    p.ext([(13.8, 28.9), (13.8, 30.4), (-6, 30.4), (-6, 28.9)][::-1], 14, (0, 0, 0), 'y', 'steel_dark', .3)
    p.box((5, 16, 3.4), (-7, 0, 29.4), 'plastic_red', .5)
    p.mark((3, -7, 30))
    p = m.part('spring', (14, 0, 24), explode=(26, 0, 37)); p.spring(1.7, .35, 11, 8, (16.2, 0, 24.6), 'z', 'steel')
    p = m.part('common', (-7, 0, 6), explode=(-14, 0, 24))
    for y in (-5, 5):
        p.box((.5, 4.6, 24), (-8, y, 17), 'brass', .1)
        for s in (-1, 1): p.cyl(1.7, .9, (-8 + s * .7, y, 27), 'x', 'silver', .25, 18)
    p.mark((-8.3, -5, 21))
    p = m.part('nc', (0, 0, 0), explode=(-2, 0, 24))
    for y in (-5, 5): p.box((.5, 4.6, 24), (-5.6, y, 17), 'brass', .1); p.cyl(1.7, .9, (-6.3, y, 27), 'x', 'silver', .25, 18)
    p.mark((-5.4, -5, 28.6))
    p = m.part('no', (0, 0, 0), explode=(-34, 0, 24))
    for y in (-5, 5): p.box((.5, 4.6, 24), (-12.4, y, 17), 'brass', .1); p.cyl(1.7, .9, (-11.7, y, 27), 'x', 'silver', .25, 18)
    p.mark((-12.6, -5, 24))
    p = m.part('lamp', explode=(18, -14, 19)); p.cyl(1.4, 3, (9.6, -8, 32), 'z', 'led_green', .6, 18); p.box((3, 2, 26), (9.6, -8, 17), 'pcb', .1); p.mark((9.6, -8, 33))
    p = m.part('cover', explode=(0, 0, 63))
    p.box((28.5, 22.5, 34), (0, 0, 20.5), 'clear', 1.2); p.cutbox((26.7, 20.7, 34), (0, 0, 19.4))
    p.mark((14, -6, 36))
    T = (0, 1.2, 1.4, 4, 4.2, 5.5); a = -5.2
    f = lambda v: [(T[0], *STILL), (T[1], *STILL), (T[2], *v), (T[3], *v), (T[4], *STILL), (T[5], *STILL)]
    m.clip('work', 5.5, {'armature': f(((0, 0, 0), ((0, 1, 0), a))), 'common': f(((0, 0, 0), ((0, 1, 0), -7.4))), 'coil': glow((0, 0), (1.2, 1), (4, 0), (5.5, 0)), 'lamp': glow((0, 0), (1.2, 1), (4, 0), (5.5, 0)), 'no': glow((0, 0), (1.45, .9), (4.05, 0), (5.5, 0)), 'nc': glow((0, .9), (1.25, 0), (4.2, .9), (5.5, .9))})
    # the open contact has welded: coil off, output still on
    m.clip('fault', 5.5, {'armature': [(0, *STILL), (1.2, *STILL), (1.4, (0, 0, 0), ((0, 1, 0), a)), (3, (0, 0, 0), ((0, 1, 0), a)), (3.2, (0, 0, 0), ((0, 1, 0), a * .55)), (5.5, (0, 0, 0), ((0, 1, 0), a * .55))], 'common': [(0, *STILL), (1.2, *STILL), (1.4, (0, 0, 0), ((0, 1, 0), -7.4)), (5.5, (0, 0, 0), ((0, 1, 0), -7.4))],
                          'coil': glow((0, 0), (1.2, 1), (3, 0), (5.5, 0)), 'lamp': glow((0, 0), (1.2, 1), (3, 0), (5.5, 0)), 'no': glow((0, 0), (1.45, .9), (5.5, .9)), 'nc': glow((0, .9), (1.25, 0), (5.5, 0))})
    return m
