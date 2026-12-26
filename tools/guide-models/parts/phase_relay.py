"""Phase monitoring relay on its rail: three phases in, one permission contact out."""
from parts._common import *


def build():
    m = Model('phase-relay'); m.camera(az=-60, el=16)
    p = m.part('rail', explode=(0, 40, 0)); rail(p, 92, (0, 32, 0)); p.mark((38, 32, 14))
    p = m.part('case')
    p.ext([(30, -45), (30, 45), (2, 45), (2, 27), (-26, 27), (-26, -27), (2, -27), (2, -45)], 44, (0, 0, 0), 'x', 'plastic_light', 1.2)
    p.box((38, .6, 50), (0, -26.2, 0), 'plastic_dark', .2); p.text('3~ 380V 50Hz', 3.4, (0, -26.7, 21), '-y', 'print_white')
    for x, t in zip((-13, 0, 13), ('L1', 'L2', 'L3')): p.text(t, 4, (x, 1.7, 31.5), '-y')
    for x, t in zip((-13, 0, 13), ('11', '14', '12')): p.text(t, 4, (x, 1.7, -31.5), '-y')
    p.mark((22, 10, 20))
    for k, z, t, a in (('asym', 9, 'ASYM %', 40), ('delay', -9, 'DELAY s', -50)):
        p = m.part(k, explode=(0, -26, 0)); p.cyl(6.6, 5, (-7, -28.6, z), 'y', 'plastic_grey', .8, 32); p.box((1.4, 1.2, 10), (-7, -31.4, z), 'print_black', .1, r=(0, a, 0)); p.text(t, 2.6, (-7, -26.7, z + 8.6), '-y', 'print_white')
        for i in range(9): q = rad(225 - i * 33.7); p.box((.4, .3, 1.6), (-7 + 8.4 * cos(q), -26.7, z + 8.4 * sin(q)), 'print_white', 0, r=(0, 90 - (225 - i * 33.7), 0))
        p.mark((-7, -32, z))
    for k, z, c, t in (('ok', 11, 'led_green', 'ON'), ('fault', 1, 'led_red', 'FAULT'), ('relay', -9, 'led_amber', 'R')):
        p = m.part(k, explode=(0, -26, 0)); led(p, (10, -26.8, z), 2, c if k != 'fault' else 'led_red'); p.text(t, 2.6, (10, -26.7, z - 4.6), '-y', 'print_white'); p.mark((12, -28, z))
    p = m.part('terminals', explode=(0, -14, 0)); 
    for x in (-13, 0, 13):
        for z in (39, -39): p.box((10, 1, 9), (x, 1.6, z), 'plastic_black', 0); terminal(p, (x, 1, z), 6.6)
    p.mark((17, 0, -40))
    for i, (k, c) in enumerate((('phase_1', 'wire_red'), ('phase_2', 'wire_yellow'), ('phase_3', 'wire_blue'))):
        x = (i - 1) * 13; p = m.part(k, (0, 0, 0), explode=(0, 0, 34)); p.sweep([(x, -1, 44), (x, -2, 54), (x * 1.3, 2, 70), (x * 1.4, 5, 84)], 2.3, c, 14); p.cyl(1.6, 5, (x, 0, 42.4), 'z', 'copper_plain', .2, 14); p.mark((x * 1.4, 1, 76))
    p = m.part('out', explode=(0, 0, -34))
    for x, c in ((-13, 'wire_white'), (0, 'wire_white')): p.sweep([(x, -1, -44), (x, -2, -54), (x * 1.2, 2, -70), (x * 1.2 + 3, 5, -80)], 1.7, c, 12)
    p.mark((0, 0, -72))
    allp = [(0, 1), (2, 1), (8.4, 1), (9, 1)]
    m.clip('work', 9, {'phase_1': glow((0, .9), (9, .9)), 'phase_2': glow((0, .9), (2.2, 0), (4, .9), (9, .9)), 'phase_3': glow((0, .9), (9, .9)),
        'ok': glow((0, 1), (9, 1)), 'fault': glow((0, 0), (2.4, 1), (4.1, 0), (5.4, 1), (7.6, 0), (9, 0)), 'relay': glow((0, 1), (2.5, 0), (4.3, 1), (5.5, 0), (7.8, 1), (9, 1)), 'out': glow((0, .9), (2.5, 0), (4.3, .9), (5.5, 0), (7.8, .9), (9, .9))})
    # reversed order: two wires change places at 5.2 s and go back at 7.4 s
    for k, d in (('phase_1', 19.5), ('phase_2', -19.5)):
        sec, tr = m.clips['work']; tr[k] = [(t, a, b, c, g) for t, a, b, c, g in tr[k]]
        path = [(0, 0), (4.9, 0), (5.3, d), (7.2, d), (7.6, 0), (9, 0)]; base = tr[k]
        def at(t, base=base):
            j = max(i for i, f in enumerate(base) if f[0] <= t); return base[j][4]
        ts = sorted({f[0] for f in base} | {t for t, _ in path})
        def mv(t, path=path):
            for (a, x), (b, y) in zip(path, path[1:]):
                if a <= t <= b: return x + (y - x) * ((t - a) / (b - a) if b > a else 0)
            return 0
        tr[k] = [(t, (mv(t), 0, 0), None, None, at(t)) for t in ts]
    return m
