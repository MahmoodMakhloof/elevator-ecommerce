"""Bridge rectifier on its heat sink: two of its four diodes carry each half of the wave."""
from parts._common import *


def build():
    m = Model('bridge'); m.camera(az=-58, el=30); m.ghost = ['body']
    p = m.part('sink', explode=(0, 0, -34))
    p.box((78, 62, 5), (0, 0, -8), 'aluminium', .6)
    for i in range(11): p.box((78, 2, 24), (0, -29 + i * 5.8, -22), 'aluminium', .4)
    p.mark((39, -18, -14))
    p = m.part('paste', explode=(0, 0, -15)); p.box((34, 34, .6), (0, 0, -5.2), 'print_white', 0)
    p = m.part('case', explode=(0, 0, 0))
    p.ext(rrect(36, 36, 3), 4, (0, 0, -3), 'z', 'aluminium', .6)
    p.mark((18, -10, -3))
    p = m.part('body', explode=(0, 0, 46))
    p.ext([(-16.4, -16.4), (16.4, -16.4), (16.4, 11), (11, 16.4), (-16.4, 16.4)], 12, (0, 0, 5), 'z', 'chip', 1); p.hole(3, 60, (0, 0, 5))
    p.text('KBPC 3510', 3.6, (0, -9, 11.1), 'z', 'print_white'); p.text('35A 1000V', 3, (0, -13, 11.1), 'z', 'print_white')
    p.mark((-10, -4, 11))
    pos = {'plus': (11, 11, 'led_red', '+'), 'minus': (-11, -11, 'print_black', '−'), 'ac1': (-11, 11, 'print_white', '~'), 'ac2': (11, -11, 'print_white', '~')}
    names = {'plus': 'dc_plus', 'minus': 'dc_minus', 'ac1': 'ac_1', 'ac2': 'ac_2'}
    for k, (x, y, c, t) in pos.items():
        p = m.part(names[k], explode=(0, 0, 20))
        p.box((.9, 6.4, 13), (x, y, 17), 'silver', .2); p.hole(.9, 9, (x, y, 20.5), 'x', n=16); p.box((4, 6.4, 1), (x, y, 1.2), 'copper_plain', .2)
        col = {'plus': 'wire_red', 'minus': 'wire_black', 'ac1': 'wire_brown', 'ac2': 'wire_blue'}[k]
        s = 1 if x > 0 else -1
        p.box((4, 7.6, 12), (x, y, 24.4), col, 1.4); p.sweep([(x, y, 29), (x, y, 38), (x + s * 10, y, 48), (x + s * 34, y * 1.2, 50), (x + s * 48, y * 1.6, 44)], 1.7, col, 12)
        p.mark((x, y - 4, 26))
    m.parts['body'].small = True; m.parts['body'].text('+', 6, (7, 14, 11.1), 'z', 'print_white'); m.parts['body'].text('~', 6, (-6, 13, 11.1), 'z', 'print_white'); m.parts['body'].text('~', 6, (5.4, -5.6, 11.1), 'z', 'print_white')
    # die pairs between the busbars
    D = {'diode_1': ((-11, 11), (11, 11)), 'diode_2': ((-11, -11), (11, -11)), 'diode_3': ((11, -11), (11, 11)), 'diode_4': ((-11, -11), (-11, 11))}
    for k, (a, b) in D.items():
        p = m.part(k, explode=(0, 0, 8)); mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
        L = (V((*b, 0)) - V((*a, 0))); hz = abs(L.x) > 1
        p.box((14, 3.4, 1.2) if hz else (3.4, 14, 1.2), (mx, my, 1.2), 'copper_plain', .3)
        p.box((6, 6, 2.4), (mx, my, 2.8), 'steel_dark', .5); d = L.normalized()
        p.box((1.2, 6.2, 2.6) if hz else (6.2, 1.2, 2.6), (mx + d.x * 1.9, my + d.y * 1.9, 2.8), 'silver', .2); p.mark((mx, my, 4))
    p = m.part('screw', explode=(0, 0, 78)); p.bolt(5, (0, 0, 11), 'z', 1, 'pan', 16)
    A = ((0, 0), (1, 1), (2.2, 0), (2.6, 0), (3.6, 1), (4.8, 0), (6, 0)); first = glow((0, 0), (1, 1), (2.6, 0), (6, 0)); second = glow((0, 0), (3.6, 1), (5.2, 0), (6, 0)); both = glow((0, 0), (1, 1), (2.6, 0), (3.6, 1), (5.2, 0), (6, 0))
    m.clip('work', 6, {'diode_1': first, 'diode_2': first, 'diode_3': second, 'diode_4': second, 'ac_1': first, 'ac_2': second, 'dc_plus': both, 'dc_minus': both})
    # one diode open: only every second half wave gets through
    m.clip('fault', 6, {'diode_3': second, 'diode_4': second, 'ac_1': first, 'ac_2': second, 'dc_plus': second, 'dc_minus': second})
    return m
