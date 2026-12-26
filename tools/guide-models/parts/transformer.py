"""Control transformer: mains taps on one side, the safety, brake and card voltages on the other."""
from parts._common import *


def build():
    m = Model('transformer'); m.camera(az=-56, el=20)
    p = m.part('foot', explode=(0, 0, -34))
    for s in (-1, 1): p.ext([(s * 26, -52), (s * 46, -52), (s * 46, -49), (s * 29, -49), (s * 29, 40), (s * 26, 40)][::s], 112, (0, 0, 0), 'x', 'galvanized', .6); [p.hole(4, 30, (x, s * 39, -50), 'z') for x in (-44, 44)]
    p.mark((40, -40, -49))
    p = m.part('core', explode=(0, 0, 0))
    p.box((120, 50, 20), (0, 0, -38), 'steel_dark', .8); p.box((120, 50, 20), (0, 0, 38), 'steel_dark', .8)
    for x in (-50, 50): p.box((20, 50, 56), (x, 0, 0), 'steel_dark', .8)
    p.box((40, 46, 56), (0, 0, 0), 'steel_dark', .4)
    p.small = True
    for i in range(-11, 12):
        y = i * 2.2
        for z in (-38, 38): p.box((120.5, .4, 20.5), (0, y, z), 'print_black', 0)
        for x in (-50, 50): p.box((20.5, .4, 56), (x, y, 0), 'print_black', 0)
    p.small = False
    for x in (-51, 51):
        for z in (-39, 39): p.bolt(7, (x, -25, z), 'y', -1); p.nut(7, (x, 27, z), 'y')
    p.mark((-50, -25, 14))
    p = m.part('primary', explode=(0, -64, 30))
    p.coil(38, 24.5, 24, (0, 0, -13.5), 'z', 'copper', 2, 64); p.tube(38.4, 37.8, 15, (0, 0, -13.5), 'z', 'plastic_yellow', .1, 64); p.mark((0, -38, -14))
    p = m.part('secondary', explode=(0, -64, 62))
    p.coil(38, 24.5, 24, (0, 0, 13.5), 'z', 'copper', 3.4, 64); p.tube(38.4, 37.8, 15, (0, 0, 13.5), 'z', 'plastic_white', .1, 64); p.mark((0, -38, 14))
    p = m.part('bobbin', explode=(0, -64, 46))
    for z in (-27, 0, 27): p.ext(rrect(78, 78, 12), 1.8, (0, 0, z), 'z', 'plastic_black', .4); p.cutbox((40.6, 46.6, 6), (0, 0, z))
    p = m.part('input', explode=(-14, -22, 52)); strip(p, 4, (-30, -12, 56), 11, (18, 15), 'plastic_light', labels=('0', '220', '380', '415'))
    for i, c in enumerate(('wire_blue', 'wire_brown', 'wire_black')): p.sweep([(-46.5 + i * 11, -21, 55), (-46.5 + i * 11, -34, 53), (-52 + i * 9, -44, 38), (-60 + i * 7, -50, 4), (-62 + i * 7, -52, -48)], 1.6, c, 10)
    p.mark((-46, -21, 62))
    p = m.part('output', explode=(14, -22, 52)); strip(p, 6, (31, -12, 56), 9.4, (18, 15), 'plastic_light', labels=('0', '24', '0', '110', '0', '180'))
    for i, c in enumerate(('wire_blue', 'wire_white', 'wire_blue', 'wire_red', 'wire_blue', 'wire_yellow')): p.sweep([(7.5 + i * 9.4, -21, 55), (7.5 + i * 9.4, -33, 53), (16 + i * 8, -43, 38), (30 + i * 6, -50, 6), (34 + i * 6, -52, -48)], 1.4, c, 10)
    p.mark((54, -21, 62))
    p = m.part('plate', explode=(0, -18, 0)); p.box((38, .8, 14), (0, -25.6, -38), 'aluminium', .1); p.text('200VA 50Hz  110V 24V 180V', 2.5, (0, -26.1, -38), '-y'); p.mark((14, -26, -38))
    m.clip('work', 6, {'input': glow((0, 0), (.8, .8), (5.4, 0), (6, 0)), 'primary': glow((0, 0), (1, 1), (5.4, 0), (6, 0)), 'core': glow((0, 0), (2, .7), (5.4, 0), (6, 0)), 'secondary': glow((0, 0), (3, 1), (5.4, 0), (6, 0)), 'output': glow((0, 0), (3.2, .8), (5.4, 0), (6, 0))})
    # an open secondary: everything before it works, nothing comes out
    m.clip('fault', 5, {'input': glow((0, 0), (.8, .8), (5, .8)), 'primary': glow((0, 0), (1, 1), (5, 1)), 'core': glow((0, 0), (1.8, .7), (5, .7))})
    return m
