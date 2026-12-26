"""Lift inverter: rectifier and switches on the heat sink, capacitors, boards, keypad, and its braking resistor."""
from parts._common import *


def build():
    m = Model('inverter'); m.camera(az=-57, el=15); m.ghost = ['cover', 'case']
    p = m.part('sink', explode=(0, 96, 0))
    p.box((150, 8, 270), (0, 46, 0), 'aluminium', 1)
    for i in range(17): p.box((2.4, 44, 262), (-68 + i * 8.5, 71, 0), 'aluminium', .5)
    for x in (-50, 50):
        for z in (-128, 128): p.box((22, 4, 26), (x, 46, z * 1.03), 'galvanized', .8); p.hole(4, 20, (x, 46, z * 1.09), 'y')
    p.mark((76, 70, 60))
    p = m.part('fan', (0, 72, 141), explode=(0, 96, 74))
    for x in (-36, 36):
        p.box((62, 62, 18), (x, 72, 141), 'plastic_black', 2); p.hole(28, 60, (x, 72, 141), 'z', n=48)
        p.cyl(11, 14, (x, 72, 141), 'z', 'plastic_dark', 1, 32)
        for k in range(7): a = 360 / 7 * k; p.box((19, .9, 11), (x + 18.5 * cos(rad(a)), 72 + 18.5 * sin(rad(a)), 141), 'plastic_dark', .2, r=(32, 0, a))
        for r_ in (13, 20, 27): p.tube(r_ + .7, r_ - .7, 1.4, (x, 72, 151), 'z', 'steel_dark', .3, 40)
        for a in (0, 90): p.box((58, 1.4, 1.4), (x, 72, 151), 'steel_dark', .2, r=(0, 0, a))
    p.mark((36, 44, 146))
    p = m.part('case', explode=(-150, 20, 0))
    p.box((150, 78, 264), (0, 4, 0), 'plastic_dark', 3); p.cutbox((144, 90, 256), (0, 6, 0))
    for s in (-1, 1):
        for i in range(9): p.cutbox((12, 40, 3.2), (s * 74, 10, 40 + i * 8))
    p.mark((-75, 10, -30))
    p = m.part('cover', explode=(-150, -96, 0))
    p.box((150, 12, 176), (0, -40, 44), 'plastic_light', 3); p.box((150, 12, 84), (0, -40, -88), 'plastic_dark', 3)
    p.box((76, 1, 10), (0, -46.3, -20), 'plastic_blue', .2); p.text('LIFT DRIVE  7.5 kW', 6, (0, -47, -20), '-y', 'print_white'); p.text('WAIT 10 MIN BEFORE OPENING', 4.6, (0, -46.4, -66), '-y', 'print_white')
    p.mark((52, -46, 100))
    p = m.part('keypad', explode=(-150, -128, 0))
    p.box((64, 8, 82), (0, -48, 78), 'plastic_black', 2.4); p.box((52, 1, 24), (0, -52.3, 101), 'display', .4); p.text('50.0', 17, (2, -53, 100), '-y', 'led_green', .1)
    for i, (x, z, c) in enumerate(((-19, 78, 'plastic_grey'), (0, 78, 'plastic_grey'), (19, 78, 'plastic_grey'), (-19, 63, 'plastic_grey'), (0, 63, 'plastic_grey'), (19, 63, 'plastic_grey'), (-14, 46, 'plastic_green'), (14, 46, 'plastic_red'))): p.box((13 if i < 6 else 22, 3, 9.6), (x, -53, z), c, 1)
    p.mark((24, -53, 113))
    p = m.part('board', explode=(0, -58, 0))
    p.box((132, 1.8, 168), (0, -25, 38), 'pcb', .2); p.box((26, 3, 26), (-20, -27.6, 60), 'chip', .5); p.box((16, 3, 16), (26, -27.6, 76), 'chip', .5)
    p.small = True
    import random; rnd = random.Random(4)
    for _ in range(46): p.box((rnd.choice((4, 6, 9)), 2.2, rnd.choice((3, 4, 6))), (rnd.uniform(-58, 58), -27, rnd.uniform(-34, 114)), rnd.choice(('chip', 'chip', 'plastic_grey', 'solder', 'copper_plain')), .2)
    for i in range(4): p.cyl(5, 12, (-52 + i * 12, -32, 8), 'y', 'plastic_blue', .5, 24)
    p.small = False
    p.mark((50, -26, 100))
    p = m.part('caps', explode=(0, -22, 0))
    for x in (-45, -15, 15, 45): p.cyl(14, 58, (x, 5, 78), 'y', 'plastic_blue', 1.2, 40); p.cyl(13, 1, (x, -24.2, 78), 'y', 'aluminium', .2, 40)
    p.box((120, 1.8, 40), (0, 35, 78), 'pcb', .2)
    p.mark((45, -24, 78))
    p = m.part('igbt', explode=(0, 40, 0))
    p.box((108, 17, 46), (0, 33, 4), 'chip', 1.4); p.box((108, 3, 58), (0, 41, 4), 'aluminium', .4)
    for i in range(6): p.box((9, 5, 8), (-44 + i * 17.6, 23, 16), 'copper_plain', .5); p.bolt(4, (-44 + i * 17.6, 20.4, 16), 'y', -1, 'pan', washer=False)
    p.mark((40, 24, -10))
    p = m.part('power', explode=(0, -40, -46))
    strip(p, 9, (0, -14, -96), 15, (26, 24), 'plastic_dark', labels=('R', 'S', 'T', 'P', 'B', 'U', 'V', 'W', 'E'))
    for i, c in enumerate(('wire_red', 'wire_yellow', 'wire_blue', None, None, 'wire_black', 'wire_black', 'wire_black', 'wire_green')):
        if c: x = -60 + i * 15; p.sweep([(x, -27, -104), (x, -29, -116), (x * 1.02, -26, -134), (x * 1.05, -22, -168)], 3, c, 12)
    p.mark((-60, -28, -98))
    p = m.part('control', explode=(0, -76, -22))
    strip(p, 14, (0, -30, -58), 8, (12, 12), 'plastic_green')
    for i, c in enumerate(('wire_grey', 'wire_grey', 'wire_white', 'wire_white', 'wire_grey', 'wire_brown')): p.sweep([(-52 + i * 8, -37, -61), (-52 + i * 8, -40, -72), (-58 + i * 6, -38, -96), (-60 + i * 5, -36, -150)], 1, c, 8)
    p.mark((52, -37, -58))
    p = m.part('resistor', explode=(70, 0, 0))
    p.box((58, 34, 200), (150, 40, -30), 'aluminium', 2)
    for s in (-1, 1):
        for i in range(12): p.box((2.4, 30, 190), (150 + s * (6 + i * 0) + s * 24, 40, -30), 'aluminium', .3) if i == 0 else None
    for i in range(12): p.box((60, 36, 2), (150, 40, -118 + i * 16), 'aluminium', .3)
    for x in (142, 158): p.sweep([(x, 40, 70), (x, 40, 86), (x - 12, 36, 98), (x - 30, 34, 90)], 2.4, 'wire_brown', 10)
    p.mark((150, 22, 20))
    spin = [(0, *STILL), (6, (0, 0, 0), None)]
    m.clip('work', 6, {'power': glow((0, 0), (.6, .8), (5.6, 0), (6, 0)), 'caps': glow((0, 0), (1.8, .9), (5.6, 0), (6, 0)), 'igbt': glow((0, 0), (3, 1), (4.4, 0), (6, 0)), 'resistor': glow((0, 0), (4.5, 1), (5.7, 0), (6, 0)), 'keypad': glow((0, 0), (.4, .2), (5.8, 0), (6, 0))})
    # braking with an open resistor: the voltage on the capacitors climbs until the drive trips
    m.clip('fault', 6, {'power': glow((0, 0), (.4, .8), (6, .8)), 'caps': glow((0, 0), (.9, .3), (2.6, .5), (3.3, .75), (4, 1), (6, 1)), 'igbt': glow((0, 0), (1.2, 1), (4.2, 0), (6, 0)), 'keypad': glow((0, 0), (4.3, .7), (6, .7))})
    return m
