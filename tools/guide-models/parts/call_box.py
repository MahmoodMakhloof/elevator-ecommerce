"""Car operating panel: buttons with their light ring, display, alarm and intercom; one button taken apart."""
from parts._common import *


def build():
    m = Model('call-box'); m.camera(az=-60, el=14)
    p = m.part('box', explode=(0, 70, 0)); p.box((150, 46, 400), (0, 26, 0), 'galvanized', 1.2); p.cutbox((146, 50, 396), (0, 21, 0)); p.mark((75, 30, 120))
    p = m.part('plate', explode=(0, 0, 0))
    p.box((170, 3, 420), (0, 0, 0), 'stainless', 1); p.cutbox((86, 12, 56), (0, 0, 150))
    holes = [(-32, 78), (32, 78), (-32, 30), (32, 30), (-32, -18), (32, -18), (-32, -72), (32, -72)]
    for x, z in holes: p.hole(16.6, 12, (x, 0, z), 'y', n=40)
    p.hole(12, 12, (-32, 0, -124), 'y', n=32); p.hole(9, 12, (32, 0, -124), 'y', n=32)
    for i in range(5):
        for j in range(3): p.hole(1.8, 12, (-20 + i * 10, 0, -164 + j * 9), 'y', n=10)
    for x in (-76, 76):
        for z in (-202, 202): p.bolt(4.4, (x, -1.5, z), 'y', -1, 'cap', washer=False, mat='steel')
    p.text('8 PERSONS  630 KG', 7, (0, -1.7, -188), '-y'); p.mark((70, -2, -100))
    p = m.part('display', explode=(0, -60, 0)); p.box((84, 14, 54), (0, 5, 150), 'plastic_black', 1); p.box((80, .8, 50), (0, -2.3, 150), 'display', .3); p.text('3', 40, (12, -2.9, 150), '-y', 'led_red', .1); p.ext([(-26, 141), (-14, 141), (-20, 160)], .5, (0, -2.9, 0), 'y', 'led_red', .1); p.mark((36, -3, 172))
    names = ('5', '6', '3', '4', '1', '2')
    for grp, idx in (('buttons', (0, 1, 3, 4, 5)), ('press', (2,))):
        # the lit button is split in three pieces; the rest stay whole
        for i in idx:
            x, z = holes[i]
            if grp == 'buttons':
                p = m.parts.get('buttons') or m.part('buttons', explode=(0, -60, 0))
                p.tube(16, 13.4, 5, (x, -1.6, z), 'y', 'plastic_white', .7, 44); p.cyl(12.8, 6, (x, -1.8, z), 'y', 'stainless', 1.2, 44); p.text(names[i], 13, (x, -4.9, z), '-y'); p.cyl(14, 20, (x, 11, z), 'y', 'plastic_black', .8, 36)
    m.parts['buttons'].mark((32, -5, 88))
    x, z = holes[2]
    p = m.part('press', explode=(0, -148, 0)); p.cyl(12.8, 6, (x, -1.8, z), 'y', 'stainless', 1.2, 44); p.text('3', 13, (x, -4.9, z), '-y'); p.mark((x + 6, -5, z + 6))
    p = m.part('ring', explode=(0, -112, 0)); p.tube(16, 13.4, 5, (x, -1.6, z), 'y', 'led_blue', .7, 44); p.mark((x - 12, -4, z + 9))
    p = m.part('spring', explode=(0, -84, 0)); p.spring(8, .7, 10, 3.5, (x, 6, z), 'y', 'steel'); p.mark((x, 5, z - 8))
    p = m.part('body', explode=(0, -56, 0)); p.cyl(14, 16, (x, 13, z), 'y', 'plastic_black', .8, 36); p.box((12, 3, 9), (x, 4.6, z), 'chip', .5); p.cyl(2, 3, (x, 2.6, z), 'y', 'plastic_white', .3, 16); p.box((14, 8, 8), (x, 24, z), 'plastic_white', .6)
    for i, c in enumerate(('wire_red', 'wire_black', 'wire_white', 'wire_blue')): p.sweep([(x - 4.5 + i * 3, 27, z), (x - 4.5 + i * 3, 34, z - 3), (x - 6 + i * 3, 38, z - 22), (x - 6 + i * 3, 38, z - 44)], .9, c, 8)
    p.mark((x + 12, 12, z))
    p = m.part('doorkeys', explode=(0, -60, 0))
    for i in (6, 7):
        a, b = holes[i]; p.tube(16, 13.4, 5, (a, -1.6, b), 'y', 'plastic_white', .7, 44); p.cyl(12.8, 6, (a, -1.8, b), 'y', 'stainless', 1.2, 44); s = 1 if i == 6 else -1
        for d in (-1, 1): p.ext([(a + d * 2 + (0 if s > 0 else d * 6), b - 4), (a + d * 8 - (0 if s > 0 else d * 6), b), (a + d * 2 + (0 if s > 0 else d * 6), b + 4)], .5, (0, -4.9, 0), 'y', 'print_black', 0)
    p.mark((32, -5, -62))
    p = m.part('alarm', explode=(0, -60, 0)); p.tube(12, 10, 5, (-32, -1.6, -124), 'y', 'plastic_yellow', .6, 40); p.cyl(9.6, 7, (-32, -2.4, -124), 'y', 'plastic_yellow', 1, 40)
    p.lathe([(0, 5), (1, 5), (3, 2.6), (3.6, -1), (5, -3), (0, -3)], (-32, -6, -124), 'z', 'print_black', 20, b=0); p.mark((-32, -7, -115))
    p = m.part('key', explode=(0, -60, 0)); p.cyl(9, 5, (32, -2, -124), 'y', 'steel', .8, 36); p.cyl(5.6, 2, (32, -5, -124), 'y', 'brass', .3, 28); p.box((1.4, .8, 7), (32, -6.2, -124), 'print_black', 0); p.mark((32, -6, -116))
    p = m.part('intercom', explode=(0, 34, 0)); p.cyl(23, 12, (0, 9, -155), 'y', 'plastic_black', 1, 40); p.cyl(10, 8, (0, 18, -155), 'y', 'magnet', .8, 30); p.mark((0, 2, -146))
    p = m.part('board', explode=(0, 44, 0)); p.box((120, 2, 210), (0, 32, 60), 'pcb', .3); p.small = True
    import random; rnd = random.Random(3)
    for _ in range(30): p.box((rnd.choice((5, 8, 12)), 3, rnd.choice((4, 6))), (rnd.uniform(-52, 52), 29.6, rnd.uniform(-38, 158)), rnd.choice(('chip', 'plastic_white', 'solder')), .2)
    p.small = False; p.mark((52, 30, 100))
    T = (0, 1, 1.2, 1.5, 5)
    m.clip('work', 5, {'press': hold((0,), (1,), (1.2, (0, 2.6, 0)), (1.5,), (5,)), 'spring': hold((0, None, None, (1, 1, 1)), (1, None, None, (1, 1, 1)), (1.2, None, None, (1, .74, 1)), (1.5, None, None, (1, 1, 1)), (5, None, None, (1, 1, 1))), 'ring': glow((0, 0), (1.3, 1), (4.6, 0), (5, 0)), 'body': glow((0, 0), (1.15, .8), (1.6, 0), (5, 0)), 'board': glow((0, 0), (1.5, .7), (4.6, 0), (5, 0))})
    # a button that stays in: the call never ends
    m.clip('fault', 5, {'press': hold((0,), (1,), (1.2, (0, 2.6, 0)), (5, (0, 2.6, 0))), 'spring': hold((0, None, None, (1, 1, 1)), (1, None, None, (1, 1, 1)), (1.2, None, None, (1, .74, 1)), (5, None, None, (1, .74, 1))), 'ring': glow((0, 0), (1.3, 1), (5, 1)), 'body': glow((0, 0), (1.15, .8), (5, .8)), 'board': glow((0, 0), (1.5, .7), (5, .7))})
    return m
