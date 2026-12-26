"""Centre-opening automatic doors seen from the shaft side: operator, belt, hangers, panels, sill, curtain, contact."""
from parts._common import *


def build():
    m = Model('doors', scale=.002); m.camera(az=-62, el=9)
    p = m.part('header', explode=(0, 160, 0)); p.box((1960, 14, 330), (0, 60, 2230), 'galvanized', 3); p.box((1960, 80, 10), (0, 24, 2390), 'galvanized', 3); p.box((1960, 60, 8), (0, 34, 2068), 'galvanized', 3)
    p.mark((-880, 52, 2330))
    p = m.part('track', explode=(0, 90, 0)); p.box((1900, 10, 46), (0, 44, 2196), 'steel', 2); p.cyl(9, 1900, (0, 30, 2219), 'x', 'steel_bright', 2, 24); p.mark((-600, 20, 2219))
    for k, s in (('l', -1), ('r', 1)):
        h = m.part(f'hanger_{k}', explode=(0, -120, 0)); h.box((420, 7, 150), (s * 236, 2, 2140), 'galvanized', 3); [h.bolt(12, (s * 236 + dx, -2, 2092), 'y', -1) for dx in (-150, 150)]; h.box((70, 40, 60), (s * 60, 18, 2288), 'galvanized', 3); h.box((60, 7, 150), (s * 60, 2, 2230), 'galvanized', 3); h.mark((s * 236, -3, 2150))
        r = m.part(f'wheel_{k}', explode=(0, -120, 0), parent=f'hanger_{k}')
        for dx in (-150, 150): r.lathe([(8, -9), (30, -9), (33, -7), (27, 0), (33, 7), (30, 9), (8, 9)], (s * 236 + dx, 28, 2250), 'y', 'plastic_white', 48, b=.8); r.bolt(12, (s * 236 + dx, 14, 2250), 'y', -1); r.cyl(15, 16, (s * 236 + dx * .8, 28, 2176), 'y', 'plastic_white', 1.4, 32); r.bolt(9, (s * 236 + dx * .8, 18, 2176), 'y', -1)
        r.mark((s * 236 - 150, 16, 2262))
        q = m.part(f'panel_{k}', explode=(0, -230, 0), parent=f'hanger_{k}'); q.box((468, 32, 2046), (s * 236, 0, 1040), 'stainless', 3); q.box((468, 4, 90), (s * 236, -17, 60), 'steel', 1); q.mark((s * 236, -17, 1300))
        g = m.part(f'shoe_{k}', explode=(0, 0, -110), parent=f'panel_{k}'); [g.box((90, 9, 44), (s * 236 + dx, 0, 0), 'plastic_green', 2) for dx in (-150, 150)]; [g.box((100, 22, 8), (s * 236 + dx, 0, 18), 'steel', 1) for dx in (-150, 150)]; g.mark((s * 236 - 150, -6, 6))
    p = m.part('motor', explode=(120, -60, 60)); p.cyl(52, 130, (800, 120, 2300), 'y', 'paint_dark', 4, 48); p.cyl(34, 34, (800, 16, 2300), 'y', 'steel', 2, 40); p.box((190, 46, 120), (560, 28, 2330), 'plastic_dark', 5); p.text('DOOR DRIVE', 20, (560, 4, 2340), '-y', 'print_white'); p.mark((800, -2, 2310))
    p = m.part('pulley', explode=(-60, -60, 60)); p.cyl(34, 34, (-800, 16, 2300), 'y', 'steel', 2, 40); p.bolt(16, (-800, -2, 2300), 'y', -1); p.mark((-800, -4, 2310))
    p = m.part('belt', explode=(0, -30, 60))
    for z in (2335, 2265): p.box((1600, 22, 4), (0, 16, z), 'belt', .5)
    for s in (-1, 1): p.tube(37, 33, 22, (s * 800, 16, 2300), 'y', 'belt', .5, 48)
    p.mark((-300, 4, 2336))
    p = m.part('contact', explode=(0, -200, 120)); p.box((90, 34, 46), (0, 34, 2350), 'plastic_yellow', 4); p.box((16, 10, 40), (-14, 22, 2318), 'copper_plain', 1); p.box((16, 10, 40), (14, 22, 2318), 'copper_plain', 1); p.mark((0, 16, 2352))
    p = m.part('skate', explode=(0, -330, 0), parent='panel_r')
    for dx in (0, 78): p.box((8, 60, 420), (130 + dx, -48, 1700), 'steel', 2)
    for z in (1560, 1840): p.box((96, 6, 24), (169, -24, z), 'galvanized', 2)
    p.mark((134, -78, 1760))
    p = m.part('sill', explode=(0, 0, -130)); p.box((1960, 110, 34), (0, 0, -22), 'aluminium', 3); p.cutbox((2000, 13, 26), (0, 0, -6)); p.cutbox((2000, 5, 8), (0, 34, -3)); p.cutbox((2000, 5, 8), (0, -34, -3)); p.mark((-700, -40, -6))
    p = m.part('jamb', explode=(0, 160, 0)); [p.box((70, 60, 2060), (s * 520, 80, 1030), 'stainless', 4) for s in (-1, 1)]; p.box((1110, 60, 60), (0, 80, 2030), 'stainless', 4); p.mark((-520, 50, 900))
    for k, s in (('curtain', -1), ('curtain_b', 1)):
        p = m.part(k, explode=(0, 30, 0)); p.box((14, 34, 1960), (s * 478, 76, 1010), 'plastic_black', 2); p.small = True; [p.cyl(4, 3, (s * 470, 76, 90 + i * 96), 'x', 'display', .5, 12) for i in range(20)]; p.small = False; p.mark((s * 470, 60, 1500))
    p = m.part('beam', explode=(0, 30, 0)); [p.cyl(2.2, 940, (0, 76, 186 + i * 192), 'x', 'led_red', 0, 8) for i in range(10)]; p.mark((0, 76, 1530))
    W = 452
    go = lambda s: hold((0,), (.8,), (2.8, (s * W, 0, 0)), (4.4, (s * W, 0, 0)), (7,), (7.6,))
    m.clip('work', 7.6, {'hanger_l': go(-1), 'hanger_r': go(1), 'contact': glow((0, .9), (.95, 0), (6.95, .9), (7.6, .9)), 'motor': glow((0, 0), (.8, .5), (2.9, 0), (4.4, .5), (7, 0), (7.6, 0)), 'curtain': glow((0, 0), (1, .7), (6.8, 0), (7.6, 0)), 'curtain_b': glow((0, 0), (1, .7), (6.8, 0), (7.6, 0))})
    # someone in the way: the curtain opens the doors again
    re_ = lambda s: hold((0, (s * W, 0, 0)), (.6, (s * W, 0, 0)), (2, (s * W * .5, 0, 0)), (3.1, (s * W, 0, 0)), (4.2, (s * W, 0, 0)), (6.6,), (7,))
    m.clip('fault', 7, {'hanger_l': re_(-1), 'hanger_r': re_(1), 'beam': glow((0, 0), (1.9, 1), (3, 0), (7, 0)), 'motor': glow((0, 0), (.6, .5), (3.1, 0), (4.2, .5), (6.6, 0), (7, 0)), 'curtain': glow((0, .7), (7, .7)), 'curtain_b': glow((0, .7), (7, .7)), 'contact': glow((0, 0), (6.55, .9), (7, .9))})
    return m
