"""Counterweight: frame, weights, shoes on their rails, the rope hitch and the plate that meets the buffer."""
from parts._common import *


def build():
    m = Model('counterweight', scale=.003); m.camera(az=-60, el=13)
    def rail_(p, x, s):
        p.box((62, 9, 1900), (x, 0, 0), 'steel', 1, r=(0, 0, 90)); p.box((52, 9, 1900), (x - s * 30, 0, 0), 'steel_bright', 1)
    p = m.part('rail', explode=(0, 90, 0)); rail_(p, 560, 1); rail_(p, -560, -1); p.mark((540, -8, 860))
    p = m.part('frame'); [p.box((60, 110, 1560), (s * 440, 0, 0), 'paint_dark', 5) for s in (-1, 1)]; [None for s in (-1, 1)]; [p.box((940, 24, 160), (0, y, 760), 'paint_dark', 5) for y in (-46, 46)]; p.box((940, 110, 40), (0, 0, -770), 'paint_dark', 5); p.box((300, 90, 40), (0, 0, 700), 'paint_dark', 5); p.mark((-440, -56, 300))
    n = 15
    for k, idx in (('fill', range(0, n - 1)), ('fill_top', (n - 1,))):
        p = m.part(k, explode=(0, -190 if k == 'fill' else -190, 0 if k == 'fill' else 190))
        for i in idx: p.box((806, 96, 66), (0, 0, -712 + i * 69), 'concrete' if i > 9 else 'cast_iron', 5)
        p.mark((120, -50, -712 + (idx[-1] if k != 'fill' else 4) * 69))
    p = m.part('clamp', explode=(0, -190, 330)); [p.box((90, 104, 30), (s * 330, 0, 312), 'paint_yellow', 4) for s in (-1, 1)]; [p.bolt(18, (s * 330, 0, 327), 'z') for s in (-1, 1)]; p.mark((330, -54, 320))
    p = m.part('shoe', explode=(0, -150, 0)); [(p.box((60, 84, 130), (s * 500, 0, z), 'cast_iron', 5), p.box((40, 22, 134), (s * 520, 0, z), 'plastic_green', 1)) for s in (-1, 1) for z in (690, -690)]; p.mark((500, -44, 690))
    p = m.part('hitch', explode=(0, 0, 130)); [(p.cyl(10, 250, (x, 0, 770), 'z', 'zinc', 1, 16), p.spring(21, 4.4, 84, 5, (x, 0, 620), 'z', 'steel_dark'), p.nut(18, (x, 0, 566), 'z'), p.box((44, 36, 84), (x, 0, 916), 'cast_iron', 4)) for x in (-90, -30, 30, 90)]; p.mark((30, -20, 916))
    p = m.part('rope', explode=(0, 0, 190)); [p.sweep([(x, 0, 950), (x, 0, 1240)], 7.5, 'rope', 12, straight=True) for x in (-90, -30, 30, 90)]; p.mark((90, -8, 1130))
    p = m.part('plate', explode=(0, 0, -120)); p.box((220, 110, 30), (0, 0, -806), 'steel', 4); p.box((150, 90, 70), (0, 0, -856), 'rubber', 8); p.mark((60, -56, -806))
    p = m.part('buffer', explode=(0, 0, -200)); p.cyl(58, 200, (0, 0, -1080), 'z', 'plastic_yellow', 22, 48); p.box((210, 170, 24), (0, 0, -1190), 'paint_dark', 4); p.mark((0, -58, -1070))
    go = hold((0,), (.6,), (2.8, (0, 0, -92)), (3.6, (0, 0, -92)), (5.4,), (6,))
    m.clip('work', 6, {k: go for k in ('frame', 'fill', 'fill_top', 'clamp', 'shoe', 'hitch', 'rope', 'plate')}); return m
