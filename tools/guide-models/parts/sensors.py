"""Position in the shaft: magnets on the rail read by the car's sensors, and the limit switch at the end of travel."""
from parts._common import *


def t_rail(p, h, z, x=0, y=0):
    """T89 guide rail."""
    p.ext([(x - 44.5, y + 8), (x + 44.5, y + 8), (x + 44.5, y), (x + 9, y - 3), (x + 8, y - 54), (x - 8, y - 54), (x - 9, y - 3), (x - 44.5, y)][::-1], h, (0, 0, z), 'z', 'steel', .8)


def build():
    m = Model('sensors'); m.camera(az=-66, el=13)
    p = m.part('rail'); t_rail(p, 700, 0, -120, 40)
    for z in (-300, 300): p.box((130, 10, 60), (-120, 53, z), 'galvanized', 1); [p.bolt(12, (-120 + s * 50, 48, z), 'y', -1) for s in (-1, 1)]; [p.box((26, 12, 30), (-120 + s * 47, 42, z), 'galvanized', 1) for s in (-1, 1)]
    p.mark((-112, -10, 330))
    p = m.part('bar'); p.box((6, 40, 700), (28, 40, 0), 'galvanized', .8)
    for z in (-300, 300): p.box((150, 6, 30), (-42, 62, z), 'galvanized', .8)
    p.mark((31, 40, -250))
    for k, zs in (('magnet', (-190,)), ('magnet_b', (30,))):
        p = m.part(k, explode=(0, -40, 0))
        for z in zs: p.box((26, 8, 120), (42, 26, z), 'magnet', .8); p.box((27, 9, 30), (42, 26, z - 45), 'plastic_red', .6); p.box((27, 9, 30), (42, 26, z + 45), 'plastic_blue', .6)
        p.mark((44, 21, zs[0]))
    # car side: bracket with two sensors and the ramp for the limit switch
    p = m.part('bracket', (100, 0, -190), explode=(60, 0, 0))
    p.box((8, 60, 240), (132, 0, -190), 'galvanized', 1); p.box((70, 6, 40), (100, 6, -150), 'galvanized', .8); p.box((70, 6, 40), (100, 6, -230), 'galvanized', .8); p.mark((136, -10, -100))
    for k, z in (('sensor_up', -150), ('sensor_down', -230)):
        p = m.part(k, (72, 0, z), explode=(24, -46, 0), parent=None)
        p.box((26, 22, 64), (70, -8, z), 'plastic_black', 2); p.box((14, .6, 30), (70, -19.4, z - 6), 'print_white', 0); p.text('MPS', 6, (70, -19.8, z - 6), '-y')
        for s in (-1, 1): p.bolt(4.6, (80, -19, z + s * 24), 'y', -1, 'pan', washer=False)
        p.sweep([(70, -6, z - 32), (71, -5, z - 44), (96, -4, z - 58), (122, 0, z - 40)], 2.6, 'wire_black', 10); p.mark((60, -19, z))
        q = m.part('led_' + k.split('_')[1], (72, 0, z), explode=(24, -46, 0)); q.cyl(3, 3, (70, -20, z + 20), 'y', 'led_red', .7, 20); q.mark((70, -22, z + 20))
    p = m.part('ramp', (150, 0, -190), explode=(110, 0, 0)); p.ext([(140, -60), (150, -90), (150, -290), (140, -320), (136, -320), (136, -60)][::-1], 34, (0, -40, 0), 'y', 'steel', .8); p.mark((146, -57, -180))
    p = m.part('limit', explode=(70, 0, 40))
    p.box((8, 40, 120), (232, -40, 250), 'galvanized', 1); p.box((38, 34, 74), (212, -40, 250), 'plastic_blue', 2.4); p.box((39, 35, 12), (212, -40, 290), 'plastic_black', 1); p.sweep([(212, -40, 212), (212, -40, 190), (222, -40, 150), (224, -40, 80)], 3.6, 'wire_black', 10); p.mark((206, -57, 262))
    p = m.part('roller', (212, -62, 262), explode=(70, -60, 40))
    p.cyl(9, 12, (212, -62, 262), 'y', 'steel', .8, 28); p.ext([(207, 262), (217, 262), (177, 214), (169, 220)][::-1], 5, (0, -66, 0), 'y', 'steel', 1); p.cyl(13, 10, (173, -58, 217), 'y', 'plastic_red', 1.4, 36); p.cyl(3, 18, (173, -62, 217), 'y', 'steel_bright', .4, 18); p.mark((173, -64, 226))
    # travel: level at the first floor, run to the second, over-run into the limit switch
    run = [(0, 0), (1, 0), (3, 220), (4.4, 220), (5.8, 428), (7, 428), (8.4, 220), (9, 220)]
    go = [(t, (0, 0, z), None) for t, z in run]
    def lit(on): return [(t, (0, 0, z), None, None, g) for (t, z), g in zip(run, on)]
    clip = {k: go for k in ('bracket', 'sensor_up', 'sensor_down', 'ramp')}
    fine = [(0, 0, 1), (.98, 0, 1), (1.7, 60, 0), (2.5, 185, 0), (2.9, 219, 1), (4.4, 220, 1), (5, 300, 0), (5.8, 428, 0), (7, 428, 0), (8.3, 222, 0), (8.5, 220, 1), (9, 220, 1)]
    L = [(t, (0, 0, z), None, None, g) for t, z, g in fine]
    clip |= {'led_up': L, 'led_down': L, 'roller': [(0, *STILL), (5.2, *STILL), (5.6, (0, 0, 0), ((0, 1, 0), 34)), (7.2, (0, 0, 0), ((0, 1, 0), 34)), (7.7, *STILL), (9, *STILL)], 'limit': glow((0, 0), (5.7, 1), (7.3, 0), (9, 0)), 'magnet': glow((0, .6), (1.4, 0), (9, 0)), 'magnet_b': glow((0, 0), (2.9, .6), (4.7, 0), (8.4, .6), (9, .6))}
    m.clip('work', 9, clip)
    # the reader misses the magnet: the car runs past its floor into the limit switch
    sm = lambda u: u * u * (3 - 2 * u); past = [(1 + 3.4 * i / 14, 428 * sm(i / 14)) for i in range(15)]
    run = [(t, (0, 0, z), None) for t, z in [(0, 0)] + past + [(6, 428)]]; dark = [(t, (0, 0, z), None, None, 1 if z < 8 else 0) for t, z in [(0, 0)] + past + [(6, 428)]]
    m.clip('fault', 6, {k: run for k in ('bracket', 'sensor_up', 'sensor_down', 'ramp')} | {'led_up': dark, 'led_down': dark, 'roller': [(0, *STILL), (3.45, *STILL), (4.06, (0, 0, 0), ((0, 1, 0), 34)), (6, (0, 0, 0), ((0, 1, 0), 34))], 'limit': glow((0, 0), (4.1, 1), (6, 1)), 'magnet': glow((0, .6), (1.6, 0), (6, 0))})
    return m
