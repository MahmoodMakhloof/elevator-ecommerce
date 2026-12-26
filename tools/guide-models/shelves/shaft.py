"""Shaft and pit: rails and what holds, guides and stops the car on them."""
from shelves._common import *


def weights(m): from parts import counterweight as c; m.borrow(c, ['frame', 'fill', 'fill_top', 'clamp', 'shoe', 'hitch', 'rope', 'plate']); m.camera(az=-56, el=14)


def governor(m):
    """The governor with its rope, and the safety gear it trips."""
    from parts import governor as g, safety_gear as b
    m.borrow(g, ['stand', 'wheel', 'weight', 'weight_b', 'spring', 'ratchet', 'switch', 'trip', 'jaw', 'anvil']); lo, hi = m.extent()
    m.borrow(b, None, move=Matrix.Translation((hi.x + 160, lo.y + 150, 0)) @ rot((0, 0, 8)), hide=('rope', 'rod', 'switch'), ground=lo.z); m.camera(az=-62, el=14)


def tee(k=1):
    """A guide rail's section, its blade up."""
    return [(x * k, y * k) for x, y in [(-44.5, 0), (44.5, 0), (44.5, 7), (12, 11), (9, 15), (9, 26), (8, 28), (8, 62), (-8, 62), (-8, 28), (-9, 26), (-9, 15), (-12, 11), (-44.5, 7)]]


def rails(m):
    """Three guide rails, their machined blades and joint ends towards the reader."""
    m.camera(az=-62, el=24); L = 520
    def one(p, k):
        p.ext(tee(k), L, (0, 0, 0), 'y', 'steel', .8)
        for s in (-1, 1): p.box((1, L - 1, 32 * k), (s * 8.1 * k, 0, 45 * k), 'steel_bright', 0)
        p.box((15 * k, L - 1, 1), (0, 0, 62.1 * k), 'steel_bright', 0); p.box((6 * k, 12, 34 * k), (0, -L / 2 - 5, 43 * k), 'steel_bright', .8)
        for y in (-L / 2 + 26, -L / 2 + 92): [p.hole(6.4 * k, 60, (s * 30 * k, y, 4), 'z', n=28) for s in (-1, 1)] if False else [p.cyl(6.6 * k, 1, (s * 30 * k, y, 7.4 * k), 'z', 'print_black', 0, 28) for s in (-1, 1)]
    for i, (x, y, z, t, k) in enumerate(((-86, 46, 0, 0, 1.12), (38, -8, 0, 0, 1.12), (152, 60, 0, 0, .84))):
        p = m.part(f'rail{i}')
        with Placed(p, x, y, z, t): one(p, k)
    p = m.part('wood'); [p.box((420, 44, 30), (28, y, -15.4), 'wood', 2) for y in (-150, 190)]


def brackets(m):
    """Bracket, joint plate, clips and their bolts."""
    m.camera(az=-56, el=26)
    p = m.part('angle')
    with Placed(p, -40, 60, 0, 10):
        p.box((250, 110, 8), (0, 0, 4), 'galvanized', 1.2); p.box((250, 8, 128), (0, 51, 64), 'galvanized', 1.2); [p.ext([(-51, 8), (47, 8), (47, 100)], 7, (x, 0, 0), 'x', 'galvanized', 1) for x in (-121, 121)]
        for x in (-70, 70): n = p.prims; p.ext(rrect(46, 15, 7.4, 8), 3, (x, -8, 8), 'z', 'print_black', 0); p.ext(rrect(46, 15, 7.4, 8), 3, (x, 47, 78), 'y', 'print_black', 0)
        p.bolt(13, (70, 45, 78), 'y', -1); p.bolt(13, (-70, -8, 8), 'z')
    p = m.part('plate')  # the fishplate that joins two rails
    with Placed(p, 34, -92, 9, -12):
        p.box((304, 84, 14), (0, 0, 0), 'steel', 1.4); p.box((304, 22, 1), (0, 0, 7.2), 'steel_bright', 0)
        for x in (-122, -46, 46, 122):
            for y in (-27, 27): p.cyl(8.4, 1, (x, y, 7.3), 'z', 'print_black', 0, 32) if x < 100 else p.bolt(13, (x, y, 7), 'z')
    p = m.part('clips')
    for x, y, t in ((-150, -66, 34), (-196, -14, -18)):
        with Placed(p, x, y, 0, t): p.box((54, 46, 11), (0, 0, 14), 'galvanized', 2.4); p.box((16, 46, 10), (-19, 0, 5), 'galvanized', 2); p.bolt(12, (4, 0, 20), 'z')
    p = m.part('bolts')
    for x, y, t in ((176, 14, 40), (196, -28, 74), (150, -164, 12)):
        with Placed(p, x, y, 10, t): n = len(p.prims); p.bolt(13, (0, 0, 0), 'x', 1, l=46, washer=False); p.nut(13, (-30, 0, 0), 'x')


def shoes(m):
    """Sliding shoes with their linings, and a lining on its own."""
    m.camera(az=-52, el=22)
    def shoe(p, w, h, d, gap, mat, lining, base):
        p.box((base, d + 34, 13), (0, 0, 6.5), mat, 2); [p.bolt(11, (sx * (base / 2 - 16), sy * (d / 2 + 4), 13), 'z') for sx in (-1, 1) for sy in (-1, 1)]
        for s in (-1, 1): p.box((14, d, h), (s * (w / 2 - 7), 0, 13 + h / 2), mat, 2.4); p.ext([(s * (w / 2 - 1), 13), (s * (w / 2 + 24), 13), (s * (w / 2 - 1), 13 + h * .8)][::s], 12, (0, 0, 0), 'y', mat, 1.4)
        p.box((w, d, 14), (0, 0, 20), mat, 2); iw = w - 29
        for s in (-1, 1): p.box(((iw - gap) / 2, d + 10, h - 8), (s * (gap + iw) / 4, 0, 27 + (h - 8) / 2), lining, 1.6)
        p.box((iw, d + 10, 11), (0, 0, 32), lining, 1.4)
    p = m.part('cast')
    with Placed(p, -44, 36, 0, 20): shoe(p, 92, 84, 130, 18, 'cast_iron', 'nylon_green', 164)
    p = m.part('sheet')
    with Placed(p, 118, -52, 0, 12): shoe(p, 72, 62, 96, 10, 'plastic_yellow', 'plastic_black', 126)
    p = m.part('linings')
    for x, y, t in ((-58, -118, 34), (6, -138, 8)):
        with Placed(p, x, y, 0, t): p.box((26, 116, 7), (0, 0, 3.6), 'nylon_green', 1.2); [p.box((6, 116, 30), (s * 10, 0, 17), 'nylon_green', 1.2) for s in (-1, 1)]; [p.box((34, 7, 34), (0, s * 58, 17), 'nylon_green', 1.4) for s in (-1, 1)]; [p.cutbox((13, 40, 60), (0, s * 58, 36)) for s in (1,)]


def limits(m):
    """End-of-travel switches: their roller levers, one with its cover off."""
    m.camera(az=-56, el=17)
    def switch(p, mat, open_=False):
        p.box((44, 36, 96), (0, 0, 48), mat, 4); p.box((45, 37, 26), (0, 0, 84), mat, 3)
        if not open_: p.box((36, 2, 56), (0, -18.6, 36), mat, 1.4); [p.bolt(4.4, (x, -19.4, z), 'y', -1, 'pan', washer=False) for x, z in ((-14, 58), (14, 14))]; label(p, 26, 24, (0, -19.8, 36)); p.text('EN 60947', 4.4, (0, -20.4, 41), '-y'); p.text('10A 250V~', 4, (0, -20.4, 33), '-y')
        p.cyl(9.6, 14, (0, -23, 86), 'y', 'steel', 1.2, 36); p.bolt(7, (0, -30, 86), 'y', -1, 'cap', washer=False)
        a = rad(28); d = V((-sin(a), 0, cos(a))); c = V((0, -27, 86)); n = V((cos(a), 0, sin(a)))
        p.ext([((c + n * s * w_ + d * t).x, (c + n * s * w_ + d * t).z) for s, w_, t in ((-1, 8.4, -9), (1, 8.4, -9), (1, 5.4, 66), (-1, 5.4, 66))], 5, (0, -27, 0), 'y', 'steel_bright', 1.2)
        e = c + d * 64; p.cyl(15, 9, (e.x, -36, e.z), 'y', 'can_red' if mat != 'can_red' else 'plastic_black', 1.8, 48); p.cyl(4, 22, (e.x, -33, e.z), 'y', 'steel_bright', .8, 24)
        p.cyl(11, 18, (0, 4, -6), 'z', 'plastic_black', 1.6, 6)
    p = m.part('first')
    with Placed(p, -30, 20, 24, 12): switch(p, 'can_blue'); p.sweep([(0, 4, -12), (2, 4, -19), (26, -8, -20), (64, -40, -20), (92, -88, -20)], 4.4, 'wire_black', 12)
    p = m.part('second')
    with Placed(p, 62, -38, 24, -8): switch(p, 'plastic_dark'); p.sweep([(0, 4, -12), (4, 6, -19), (34, 16, -20), (72, 40, -20)], 4.4, 'wire_black', 12)


def magnets(m):
    """Magnetic switches with their round magnets and strip."""
    m.camera(az=-56, el=26)
    def sw(p, mat, name, led_):
        p.box((34, 24, 84), (0, 12, 0), mat, 2.4); [p.box((34, 8, 16), (0, 5, s * 47), mat, 1.4) for s in (-1, 1)]; [p.bolt(5, (0, 1, s * 49), 'y', -1, 'pan', washer=False) for s in (-1, 1)]
        label(p, 26, 46, (0, -.4, 6)); p.text(name, 15, (0, -1, 16), '-y'); p.text('MAGNETIC', 4.2, (0, -1, 3), '-y'); p.text('10-30 V', 4.2, (0, -1, -5), '-y'); p.cyl(2.8, 2, (0, -1, -28), 'y', led_, .4, 20)
    p = m.part('no')
    with Placed(p, -62, 34, 57, 14): sw(p, 'plastic_black', 'NO', 'led_red'); p.sweep([(0, 13, -42), (0, 13, -52), (10, 6, -54), (50, -8, -53.6), (76, -44, -53.6)], 3.4, 'wire_black', 12)
    p = m.part('bi')
    with Placed(p, 8, 46, 57, 4): sw(p, 'can_blue', 'BI', 'led_green')
    p = m.part('round')
    for x, y, z, t in ((62, -20, 0, 0), (62, -20, 11, 0), (22, -72, 0, 0)):
        p.cyl(27, 10, (x, y, z + 5.2), 'z', 'magnet', 1.2, 64); p.cyl(27.3, 2.4, (x, y, z + 9), 'z', 'can_red', .4, 64); p.cyl(6.4, .8, (x, y, z + 10.4), 'z', 'print_black', 0, 32)
    p = m.part('strip')
    with Placed(p, -64, -74, 0, 26): p.box((118, 24, 7), (0, 0, 3.6), 'magnet', .8); p.box((59, 24.4, 1), (-29.5, 0, 7.4), 'can_red', 0); p.box((59, 24.4, 1), (29.5, 0, 7.4), 'can_blue', 0); p.text('N', 13, (-29, 0, 8), 'z', 'print_white'); p.text('S', 13, (29, 0, 8), 'z', 'print_white')


def buffers(m):
    """Oil buffer, spring buffer and the pit's stop switch."""
    m.camera(az=-58, el=15)
    p = m.part('oil')
    with Placed(p, -120, 30, 0, 10):
        p.box((230, 230, 22), (0, 0, 11), 'paint_dark', 3); [p.bolt(16, (sx * 92, sy * 92, 22), 'z') for sx in (-1, 1) for sy in (-1, 1)]; p.cyl(64, 330, (0, 0, 186), 'z', 'paint_yellow', 4, 64); p.cyl(73, 26, (0, 0, 352), 'z', 'paint_dark', 3, 64); [p.ext([(66, 22), (100, 22), (66, 90)], 9, (0, 0, 0), 'y', 'paint_dark', 1) if False else None]
        p.cyl(39, 250, (0, 0, 480), 'z', 'steel_bright', 2, 56); p.cyl(60, 26, (0, 0, 614), 'z', 'rubber', 5, 56); p.cyl(14, 30, (0, -72, 270), 'y', 'brass', 2, 6); p.cyl(8.6, 32, (0, -74, 270), 'y', 'oil', 1, 24)
        label(p, 70, 56, (0, -64.4, 180), mat='aluminium'); p.text('YHC 80', 15, (0, -65.2, 190), '-y'); p.text('OIL BUFFER', 9, (0, -65.2, 170), '-y')
        p.box((44, 50, 84), (-104, 0, 366), 'plastic_yellow', 5); p.box((46, 52, 16), (-104, 0, 406), 'plastic_black', 3); p.box((14, 18, 300), (-104, 0, 172), 'galvanized', 2); p.cyl(5, 130, (-86, 0, 470), 'z', 'steel', 1, 16); p.cyl(13, 13, (-86, 0, 538), 'z', 'plastic_red', 2, 28)
    p = m.part('spring')
    with Placed(p, 158, -40, 0, -8):
        p.box((200, 200, 20), (0, 0, 10), 'paint_dark', 3); [p.bolt(16, (sx * 80, sy * 80, 20), 'z') for sx in (-1, 1) for sy in (-1, 1)]; p.cyl(44, 60, (0, 0, 50), 'z', 'paint_dark', 3, 48)
        n = 6; k = 150; p.sweep([(60 * cos(2 * pi * n * i / k), 60 * sin(2 * pi * n * i / k), 34 + 310 * min(1, max(0, (i / k - .06) / .88))) for i in range(k + 1)], 13, 'paint_yellow', 14, straight=True)
    p = m.part('stop')
    with Placed(p, 40, -230, 0, 14): p.box((104, 62, 150), (0, 0, 76), 'plastic_yellow', 7); p.cyl(17, 26, (0, -42, 92), 'y', 'plastic_red', 1, 36); p.lathe([(0, -14), (30, -14), (33, -7), (31, 6), (24, 13), (0, 15)], (0, -60, 92), 'y', 'plastic_red', 64, b=2, r=(180, 0, 0)); p.text('STOP', 24, (0, -31.8, 32), '-y')


def shaft(m):
    """The place itself: the shaft's corner, its rails, the counterweight and the buffers below."""
    m.camera(az=-50, el=17, fill=.5, pad=1.05); H = 2700
    p = m.part('walls'); p.box((1600, 90, H), (45, 645, H / 2), 'concrete', 4); p.box((90, 1330, H), (-800, -65 + 45, H / 2), 'concrete', 4); p.box((1690, 1420, 90), (0, -20, -45), 'concrete', 6)
    p.box((1602, 92, 3), (45, 645, H + 1.6), 'concrete_cut', 0); p.box((92, 1332, 3), (-800, -20, H + 1.6), 'concrete_cut', 0); p.small = True
    for z in (900, 1800): p.box((1510, 2, 6), (0, 599.4, z), 'concrete_cut', 0); p.box((2, 1240, 6), (-754.4, -20, z), 'concrete_cut', 0)
    p.small = False
    p = m.part('rail')
    for z in (330, 1330, 2330): p.box((9, 210, 90), (-750, -120, z), 'galvanized', 1.4); p.box((84, 9, 90), (-712, -200, z), 'galvanized', 1.4); p.box((84, 9, 90), (-712, -40, z), 'galvanized', 1.4); p.box((9, 190, 90), (-672, -120, z), 'galvanized', 1.4); [p.bolt(17, (-667, -120 + d * 62, z), 'x') for d in (-1, 1)]
    n = len(p.prims); p.ext([(a * 1.25, b * 1.25) for a, b in tee()], H - 20, (0, 0, H / 2), 'z', 'steel', 1.2); [p.box((1, 40, H - 24), (s_ * 10.2, 56, H / 2), 'steel_bright', 0) for s_ in (-1, 1)]; moved(p, n, at(-667, -120, 0, -90))
    p = m.part('weight'); z0, hh = 940, 1330; y = 505
    for s_ in (-1, 1): p.box((62, 12, H - 20), (s_ * 520, 590, H / 2), 'steel', 1); p.box((12, 62, H - 20), (s_ * 520, 556, H / 2), 'steel_bright', 1); p.box((60, 120, hh), (s_ * 440, y, z0 + hh / 2), 'paint_dark', 4); [p.box((52, 90, 110), (s_ * 488, y + 20, z0 + z), 'cast_iron', 5) for z in (60, hh - 60)]
    for z in (z0 + 20, z0 + hh - 30): p.box((940, 126, 90), (0, y, z), 'paint_dark', 5)
    for i in range(12): p.box((812, 108, 82), (0, y, z0 + 110 + i * 86), 'cast_iron' if i < 8 else 'concrete_cut', 5)
    [p.box((90, 118, 34), (s_ * 300, y, z0 + 110 + 12 * 86 - 26), 'paint_yellow', 4) for s_ in (-1, 1)]
    for x in (-75, -25, 25, 75): p.cyl(10, 150, (x, y, z0 + hh + 76), 'z', 'zinc', 1, 16); p.spring(19, 4, 70, 5, (x, y, z0 + hh + 56), 'z', 'steel_dark'); p.box((36, 34, 74), (x, y, z0 + hh + 176), 'cast_iron', 4); p.sweep([(x, y, z0 + hh + 200), (x, y, H + 40)], 8, 'rope', 10, straight=True)
    p = m.part('buffers')
    for x, y_ in ((0, 440),): p.box((230, 230, 22), (x, y_, 11), 'paint_dark', 3); p.cyl(58, 90, (x, y_, 66), 'z', 'paint_dark', 3, 44); p.spring(66, 15, 420, 6, (x, y_, 260), 'z', 'paint_yellow', 12, 24)
    x, y_ = 60, -190; p.box((250, 250, 24), (x, y_, 12), 'paint_dark', 3); [p.bolt(20, (x + a * 98, y_ + b * 98, 24), 'z') for a in (-1, 1) for b in (-1, 1)]; p.cyl(72, 420, (x, y_, 234), 'z', 'paint_yellow', 5, 56); p.cyl(82, 30, (x, y_, 446), 'z', 'paint_dark', 3, 56); p.cyl(44, 300, (x, y_, 600), 'z', 'steel_bright', 2, 48); p.cyl(68, 32, (x, y_, 762), 'z', 'rubber', 6, 48)
    p = m.part('ladder'); [p.box((26, 14, 1750), (-738, q, 900), 'galvanized', 3) for q in (-560, -300)]; [p.cyl(13, 262, (-738, -430, 150 + i * 270), 'y', 'galvanized', 2, 18) for i in range(7)]
    p = m.part('stop'); p.box((120, 66, 180), (560, 566, 1250), 'plastic_yellow', 8); p.cyl(36, 40, (560, 516, 1280), 'y', 'plastic_red', 7, 44); p.sweep([(560, 590, 1340), (560, 590, H - 6)], 11, 'plastic_grey', 10, straight=True)
