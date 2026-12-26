"""Lift control card: what a technician reads (display, input lamps) and what it drives (relays)."""
from parts._common import *


def build():
    m = Model('control-card'); m.camera(az=-68, el=34)
    # board lies in x (width) by z (height), facing -y
    p = m.part('board'); p.box((250, 2, 180), (0, 0, 0), 'pcb', .3)
    for x in (-118, 118):
        for z in (-83, 83): p.hole(2.2, 12, (x, 0, z), 'y', n=18); p.tube(4, 2.3, 2.3, (x, 0, z), 'y', 'solder', .1, 24); p.cyl(3, 12, (x, 7, z), 'y', 'brass', .3, 6)
    p.small = True
    import random; rnd = random.Random(9)
    for _ in range(90):
        x, z = rnd.uniform(-112, 112), rnd.uniform(-52, 50)
        if -46 < x < 60 and -4 < z < 44: continue
        p.box((rnd.choice((3, 4, 6)), 1.8, rnd.choice((2, 3))), (x, -1.8, z), rnd.choice(('chip', 'chip', 'plastic_blue', 'solder', 'copper_plain')), .15)
    for i in range(16): p.box((.7, .25, 34), (-104 + i * 13.4, -1.05, -46), 'solder', 0)
    p.small = False; p.mark((-112, -1, 40))
    p = m.part('display', explode=(0, -46, 0))
    p.box((58, 12, 26), (6, -7, 26), 'plastic_black', .6); p.box((55, .8, 23), (6, -13.2, 26), 'display', .1)
    seg = {'a': (0, 8.4, 0), 'b': (4.4, 4.2, 90), 'c': (4.4, -4.2, 90), 'd': (0, -8.4, 0), 'e': (-4.4, -4.2, 90), 'f': (-4.4, 4.2, 90), 'g': (0, 0, 0)}
    for i, ch in enumerate(('acdefg', 'abcdef', 'abged')):  # 6 0 2-like code
        for k, (sx, sz, a) in seg.items():
            p.box((6.6, .5, 1.5), (-12 + i * 18 + sx + sz * .1, -13.8, 26 + sz), 'led_red' if k in ch else 'led_off', .3, r=(0, a, 0))
    p.mark((32, -13, 38))
    p = m.part('buttons', explode=(0, -34, 0))
    for i, t in enumerate(('MENU', 'UP', 'DOWN', 'ENTER')):
        x = -22 + i * 18; p.box((11, 6, 11), (x, -4, 1), 'plastic_black', .6); p.cyl(3.4, 6, (x, -8, 1), 'y', 'plastic_grey' if i < 3 else 'plastic_red', .5, 24); p.text(t, 3, (x, -1.2, -8), '-y', 'print_white')
    p.mark((38, -8, 1))
    p = m.part('inputs', explode=(0, -40, -34))
    labels = ('COM', 'STP', 'DOR', 'LCK', 'UL', 'DL', 'SLU', 'SLD', 'M1', 'INS', 'UP', 'DN')
    strip(p, 12, (0, -8, -78), 18, (14, 16), 'plastic_green'); 
    for i, t in enumerate(labels): p.text(t, 4.4, (-99 + i * 18, -1.2, -66.5), '-y', 'print_white')
    for i, c in enumerate(('wire_blue', 'wire_grey', 'wire_grey', 'wire_grey', 'wire_grey', 'wire_grey', 'wire_grey', 'wire_grey', 'wire_grey', 'wire_grey', 'wire_grey', 'wire_grey')): p.sweep([(-99 + i * 18, -15, -83), (-99 + i * 18, -18, -94), (-99 + i * 18, -14, -112)], 1.5, c, 8)
    p.mark((108, -14, -78))
    on = ('led_green',) * 12
    for k, idx in (('lamp_stop', (0, 1)), ('lamp_door', (2,)), ('lamp_lock', (3,)), ('lamp_rest', tuple(range(4, 12)))):
        p = m.part(k, explode=(0, -40, -34))
        for i in idx: led(p, (-99 + i * 18, -2.4, -58), 2.1, 'led_green')
        p.mark((-99 + idx[-1] * 18, -4, -55))
    p = m.part('relays', explode=(0, -40, 34))
    for i in range(7): x = -96 + i * 24; p.box((19, 16, 24), (x, -9, 56), 'plastic_blue' if i < 5 else 'plastic_black', .8); p.text(('UP', 'DN', 'HS', 'LS', 'CAM', 'DO', 'DC')[i], 5, (x, -17.3, 56), '-y', 'print_white')
    p.mark((-86, -17, 62))
    p = m.part('outputs', explode=(0, -40, 62)); strip(p, 14, (-20, -8, 80), 13.5, (14, 16), 'plastic_green')
    for i in range(14): p.sweep([(-107.7 + i * 13.5, -15, 82), (-107.7 + i * 13.5, -19, 93), (-107.7 + i * 13.5, -15, 112)], 1.5, 'wire_red' if i % 2 else 'wire_black', 8) if i < 12 else None
    p.mark((-108, -15, 80))
    p = m.part('fuse', explode=(0, -30, 20)); p.box((9, 6, 30), (92, -4, 74), 'plastic_black', .6); p.cyl(2.6, 21, (92, -8.6, 74), 'z', 'clear', .2, 20); p.cyl(.4, 20, (92, -8.6, 74), 'z', 'copper_plain', 0, 8)
    for z in (62.5, 85.5): p.cyl(3, 6, (92, -8.6, z), 'z', 'silver', .3, 20)
    p.mark((92, -11, 74))
    p = m.part('supply', explode=(0, -30, 0))
    for x, z, r_, h in ((104, 40, 8, 26), (104, 20, 8, 26), (84, 40, 6, 18)): p.cyl(r_, h, (x, -h / 2 - 1, z), 'y', 'plastic_black', .7, 32); p.cyl(r_ - 1, .4, (x, -h - 1.1, z), 'y', 'aluminium', .1, 32)
    p.box((16, 11, 5), (82, -6.5, 18), 'chip', .4); p.box((18, 20, 1.6), (82, -11, 21.4), 'aluminium', .3); p.mark((104, -27, 40))
    p = m.part('cpu', explode=(0, -26, 0)); p.box((22, 2.6, 22), (-74, -2.6, 16), 'chip', .4); p.text('MCU', 5, (-74, -4, 16), '-y', 'plastic_grey')
    p.small = True
    for i in range(11):
        for s in (-1, 1): p.box((.8, .5, 2.4), (-79 - .0 + i * 1.8 - 4, -1.6, 16 + s * 12), 'solder', 0); p.box((2.4, .5, .8), (-74 + s * 12, -1.6, 7 + i * 1.8), 'solder', 0)
    p.small = False; p.box((9, 6, 20), (-46, -4, 18), 'chip', .4); p.mark((-66, -4, 24))
    p = m.part('serial', explode=(0, -30, 0)); p.box((15, 13, 16), (-104, -7.5, 18), 'plastic_black', .6); p.cutbox((11, 9, 9), (-104, -14, 18)); p.box((14, 11, 8), (-104, -6.5, -8), 'steel', .5); p.mark((-104, -14, 24))
    # reading order: everything lit; then the lock lamp goes out and the card shows its code
    m.clip('work', 8, {'lamp_stop': glow((0, .7), (1, 1), (2, .5), (8, .5)), 'lamp_door': glow((0, .7), (2, 1), (3, .5), (8, .5)), 'lamp_lock': glow((0, .7), (3, 0), (6.6, .7), (8, .7)), 'lamp_rest': glow((0, .5), (8, .5)), 'display': glow((0, 0), (4.2, .5), (6.6, 0), (8, 0)), 'relays': glow((0, .4), (3.1, 0), (6.8, .4), (8, .4))})
    return m
