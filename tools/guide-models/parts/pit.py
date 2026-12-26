"""The pit: two kinds of buffer, the stop switch, ladder and light, and the car frame coming down on them."""
from parts._common import *


def build():
    m = Model('pit', scale=.0025); m.camera(az=-58, el=17)
    p = m.part('floor', explode=(0, 0, -90)); p.box((1700, 1300, 90), (0, 0, -45), 'concrete', 6); p.box((1700, 70, 1150), (0, 615, 575), 'concrete', 6); p.box((70, 1230, 1150), (-815, -35, 575), 'concrete', 6)
    p.mark((560, -300, 0))
    p = m.part('spring', (300, 60, 60), explode=(0, 0, 40)); p.spring(62, 13, 330, 6, (300, 60, 225), 'z', 'paint_yellow', 12, 24); p.mark((300, -10, 260))
    p = m.part('springbase', explode=(0, 0, -20)); p.box((210, 210, 22), (300, 60, 11), 'paint_dark', 3); p.cyl(48, 60, (300, 60, 50), 'z', 'paint_dark', 3, 40); [p.bolt(16, (300 + sx * 84, 60 + sy * 84, 22), 'z') for sx in (-1, 1) for sy in (-1, 1)]
    p.mark((390, -30, 16))
    p = m.part('oilbuffer', explode=(0, 0, -10)); p.box((230, 230, 24), (-300, 60, 12), 'paint_dark', 3); p.cyl(66, 360, (-300, 60, 204), 'z', 'paint_yellow', 4, 56); p.cyl(74, 26, (-300, 60, 380), 'z', 'paint_dark', 3, 56); [p.bolt(16, (-300 + sx * 92, 60 + sy * 92, 24), 'z') for sx in (-1, 1) for sy in (-1, 1)]; p.mark((-240, -4, 250))
    p = m.part('gauge', explode=(0, -90, 0)); p.cyl(15, 40, (-300, -16, 300), 'y', 'brass', 2, 6); p.cyl(9, 44, (-300, -18, 300), 'y', 'oil', 1, 24); p.mark((-300, -40, 300))
    p = m.part('plunger', explode=(0, 0, 90)); p.cyl(40, 330, (-300, 60, 540), 'z', 'steel_bright', 2, 48); p.cyl(62, 26, (-300, 60, 716), 'z', 'rubber', 4, 48); p.mark((-262, 40, 600))
    p = m.part('bufferswitch', explode=(-150, 0, 0)); p.box((46, 60, 96), (-420, 60, 420), 'plastic_yellow', 6); p.box((48, 62, 18), (-420, 60, 466), 'plastic_black', 3); p.box((16, 20, 330), (-420, 60, 210), 'galvanized', 2); p.cyl(5, 200, (-398, 60, 560), 'z', 'steel', 1, 14); p.cyl(14, 14, (-398, 60, 660), 'z', 'plastic_red', 2, 24); p.mark((-420, 26, 430))
    p = m.part('stop', explode=(0, -160, 0)); p.box((120, 70, 190), (120, 545, 900), 'plastic_yellow', 8); p.cyl(34, 40, (120, 494, 930), 'y', 'plastic_red', 6, 44); p.text('STOP', 34, (120, 508, 852), '-y'); p.sweep([(120, 560, 990), (120, 570, 1060), (120, 572, 1146)], 9, 'wire_black', 10); p.mark((120, 470, 930))
    p = m.part('light', explode=(0, -160, 0)); p.cyl(62, 70, (-180, 540, 940), 'y', 'light', 14, 44); p.tube(72, 60, 26, (-180, 566, 940), 'y', 'plastic_dark', 3, 44); p.mark((-180, 500, 960))
    p = m.part('ladder', explode=(-150, 0, 0)); [p.box((26, 14, 1050), (-760, y, 560), 'galvanized', 3) for y in (-380, -60)]; [p.cyl(12, 320, (-760, -220, 90 + i * 230), 'y', 'galvanized', 2, 18) for i in range(5)]; p.mark((-744, -220, 780))
    p = m.part('tension', explode=(120, 0, 0)); p.cyl(105, 26, (640, 420, 330), 'x', 'cast_iron', 4, 64); p.box((22, 270, 34), (612, 330, 330), 'paint_dark', 4); p.box((110, 110, 130), (620, 190, 300), 'cast_iron', 6); [p.cyl(6, 830, (640, 420 + s * 103, 740), 'z', 'steel', 1, 12) for s in (-1, 1)]; p.mark((590, 180, 310))
    p = m.part('car', explode=(0, 0, 230)); p.box((1160, 150, 90), (0, 60, 910), 'paint_dark', 6); p.box((1160, 26, 170), (0, -20, 960), 'paint_dark', 5); p.box((1160, 26, 170), (0, 140, 960), 'paint_dark', 5); [p.box((190, 190, 22), (x, 60, 855), 'steel', 4) for x in (-300, 300)]; p.box((1300, 1000, 40), (0, 20, 1066), 'galvanized', 5); p.mark((420, -34, 960))
    # the car over-runs, both buffers take it, and it is lifted back
    z = ((0, 0, 0), None); d = -270
    m.clip('work', 6, {'car': hold((0,), (.8,), (2.6, (0, 0, d)), (3.8, (0, 0, d)), (5.4,), (6,)), 'plunger': hold((0,), (1.55,), (2.6, (0, 0, -148)), (3.8, (0, 0, -148)), (4.7,), (6,)),
                       'bufferswitch': glow((0, 0), (1.8, 1), (4.6, 0), (6, 0)), 'spring': hold((0, None, None, (1, 1, 1)), (6, None, None, (1, 1, 1)))})
    # the car plate meets the spring at z = 390 and the plunger at 729
    s = m.clips['work'][1]; top = 844
    s['car'] = hold((0,), (.8,), (2.6, (0, 0, -520)), (3.8, (0, 0, -520)), (5.4,), (6,)); s['plunger'] = [(t, (0, 0, min(0, (top + zz) - 729)), None) for t, zz in [(0, 0)] + [(.8 + 1.8 * i / 16, -520 * (i / 16) ** 2 * (3 - 2 * i / 16)) for i in range(17)] + [(3.8 + 1.6 * i / 16, -520 * (1 - (i / 16) ** 2 * (3 - 2 * i / 16))) for i in range(17)] + [(6, 0)]]
    s['spring'] = [(t, (0, 0, 0), None, (1, 1, min(1, max(.2, ((top + zz) - 60) / 330)))) for t, zz in [(0, 0)] + [(.8 + 1.8 * i / 16, -520 * (i / 16) ** 2 * (3 - 2 * i / 16)) for i in range(17)] + [(3.8 + 1.6 * i / 16, -520 * (1 - (i / 16) ** 2 * (3 - 2 * i / 16))) for i in range(17)] + [(6, 0)]]
    s['bufferswitch'] = glow((0, 0), (1.5, 1), (4.7, 0), (6, 0))
    return m
