"""The whole lift in one cutaway: machine room, shaft with the car at the lower floor, and the pit. 1 unit = 1 m.

x: left to right (the right wall is taken away), y: landing side (-) to the back (+), z = 0 at the lower floor.
"""
from parts._common import *
from parts import _devices as D

UP = 2400  # floor to floor
SLAB = 4900  # under the machine-room floor
ROOM = SLAB + 180  # on it
PIT = -1100
ZC = ROOM + 470  # sheave axis
ZW = ROOM + 255  # worm, brake and motor axis


def slab_edge(p, x, y0, y1, z0, z1):
    p.box((3, y1 - y0, z1 - z0), (x, (y0 + y1) / 2, (z0 + z1) / 2), 'concrete_cut', 0)


def building(m):
    h = SLAB - PIT; zc = (SLAB + PIT) / 2
    p = m.part('shaft')
    p.box((130, 2010, h), (-915, 75, zc), 'concrete', 4); p.box((1830, 130, h), (65, 1015, zc), 'concrete', 4)
    p.box((1960, 2010, 150), (0, 75, PIT - 75), 'concrete', 6)
    for x0, x1 in ((-850, -400), (400, 980)):
        p.box((x1 - x0, 130, h), ((x0 + x1) / 2, -865, zc), 'concrete', 4); p.box((x1 - x0, 5, SLAB), ((x0 + x1) / 2, -932, SLAB / 2), 'wall', 0)
    for z0, z1 in ((PIT, 0), (2000, UP), (UP + 2000, SLAB)):
        p.box((800, 130, z1 - z0), (0, -865, (z0 + z1) / 2), 'concrete', 4)
        if z0 >= 0: p.box((800, 5, z1 - z0), (0, -932, (z0 + z1) / 2), 'wall', 0)
    slab_edge(p, 981, -930, -800, PIT, SLAB); slab_edge(p, 981, 950, 1080, PIT, SLAB); slab_edge(p, 981, -930, 1080, PIT - 150, PIT)
    p.mark((-849, 500, 3300))
    p = m.part('floor')
    for z in (0, UP):
        p.box((1960, 720, 170), (0, -1290, z - 85), 'concrete', 4); p.box((1960, 720, 10), (0, -1290, z - 4), 'tile', 0); slab_edge(p, 981, -1650, -930, z - 170, z)
    p.mark((-300, -1400, 0))
    p = m.part('room')
    p.box((1960, 2010, 180), (0, 75, SLAB + 90), 'concrete', 4)
    for c, r in (((0, -100), 62), ((0, 690), 62), ((700, 0), 34), ((700, 240), 34)): p.hole(r, 500, (*c, SLAB + 90), 'z', n=24, last=0 - 1)
    slab_edge(p, 981, -930, 1080, SLAB, ROOM)
    p.box((130, 2010, 1500), (-915, 75, ROOM + 750), 'concrete', 4); p.box((1830, 130, 1500), (65, 1015, ROOM + 750), 'concrete', 4)
    p.box((5, 1880, 1500), (-849, 10, ROOM + 750), 'wall', 0); p.box((1830, 5, 1500), (65, 949, ROOM + 750), 'wall', 0)
    p.box((130, 2010, 3), (-915, 75, ROOM + 1501), 'concrete_cut', 0); p.box((1830, 130, 3), (65, 1015, ROOM + 1501), 'concrete_cut', 0); slab_edge(p, 981, 950, 1080, ROOM, ROOM + 1500)
    p.box((4, 420, 420), (-845, 420, ROOM + 1080), 'galvanized', 1); [p.box((14, 390, 26), (-838, 420, ROOM + 905 + i * 50), 'galvanized', 0, r=(0, 32, 0)) for i in range(8)]
    p.cyl(48, 420, (-790, 830, ROOM + 230), 'z', 'paint_red', 14, 28); p.cyl(14, 60, (-790, 830, ROOM + 465), 'z', 'plastic_black', 3, 16)
    p.mark((-846, -300, ROOM + 900))


def machine(m):
    p = m.part('bed')
    for x in (-400, -165): p.box((66, 1180, 100), (x, -70, ROOM + 70), 'paint_dark', 3); [p.box((90, 90, 20), (x, y, ROOM + 10), 'rubber', 2) for y in (-560, 420)]
    p.box((420, 60, 40), (-280, 430, ROOM + 100), 'paint_dark', 2); p.box((420, 60, 40), (-280, -420, ROOM + 100), 'paint_dark', 2); p.mark((-130, 300, ROOM + 110))
    p = m.part('gearbox'); X = -285
    p.cyl(225, 190, (X, 180, ZC), 'x', 'paint_body', 14, 56); p.cyl(170, 26, (X + 104, 180, ZC), 'x', 'paint_body', 6, 48); p.cyl(74, 40, (X + 124, 180, ZC), 'x', 'paint_body', 5, 36)
    p.box((186, 470, 190), (X, 175, ZW + 6), 'paint_body', 16); p.box((250, 380, 36), (X, 180, ROOM + 138), 'paint_body', 5); p.box((170, 300, 200), (X, 180, ZW + 130), 'paint_body', 10)
    p.cyl(66, 40, (X, -75, ZW), 'y', 'paint_body', 5, 36); [p.bolt(16, c, 'x', washer=False) for c in p.ring(10, 148, (X + 117, 180, ZC))]; [p.bolt(18, (X + sx * 104, 180 + sy * 165, ROOM + 156), 'z') for sx in (-1, 1) for sy in (-1, 1)]
    p.cyl(17, 10, (X + 97, 40, ZW + 26), 'x', 'oil', 1, 20); p.tube(24, 16, 12, (X + 97, 40, ZW + 26), 'x', 'zinc', 1, 20); p.cyl(20, 46, (X, 180, ZC + 240), 'z', 'plastic_yellow', 4, 20)
    p.mark((X + 118, 150, ZC + 120))
    p = m.part('sheave', (0, 180, ZC))
    pr = [(236, -66), (300, -66)] + [q for i in range(4) for q in ((300, -58 + i * 30), (284, -50 + i * 30), (284, -44 + i * 30), (300, -36 + i * 30))] + [(300, 66), (236, 66)]
    p.lathe(pr, (0, 180, ZC), 'x', 'cast_iron', 72, b=0); p.ext([(y + 0, z) for y, z in arc(180, ZC, 240, 0, 360, 56)[:-1]], 34, (0, 0, 0), 'x', 'paint_yellow', 0, holes=[(180 + 150 * cos(rad(60 * i)), ZC + 150 * sin(rad(60 * i)), 46) for i in range(6)])
    p.cyl(66, 120, (0, 180, ZC), 'x', 'cast_iron', 5, 36); p.cyl(38, 330, (-60, 180, ZC), 'x', 'steel_bright', 3, 28); p.mark((40, 60, ZC + 210))
    p = m.part('brake')
    p.cyl(112, 76, (X, -145, ZW), 'y', 'steel_bright', 3, 48)
    for s in (-1, 1):
        p.box((30, 60, 270), (X + s * 138, -145, ZW + 30), 'paint_dark', 5); p.lathe([(113, -30), (124, -30), (124, 30), (113, 30)], (X, -145, ZW), 'y', 'friction', 48, -38 + (180 if s < 0 else 0), 38 + (180 if s < 0 else 0), 0)
        p.spring(18, 4, 70, 5, (X + s * 192, -145, ZW + 130), 'x', 'steel_dark'); p.nut(14, (X + s * 234, -145, ZW + 130), 'x')
    p.cyl(7, 500, (X, -145, ZW + 130), 'x', 'zinc', 1, 14); p.box((170, 92, 100), (X, -145, ZW + 212), 'paint_red', 8); p.box((60, 60, 16), (X, -145, ZW + 270), 'plastic_black', 3); p.box((12, 14, 200), (X + 60, -190, ZW + 330), 'paint_yellow', 3, r=(14, 0, 0))
    p.mark((X + 60, -192, ZW + 220))
    p = m.part('motor'); c = (X, -440, ZW)
    p.cyl(118, 400, c, 'y', 'paint_grey', 6, 48); [p.box((9, 380, 26), (X + 124 * cos(rad(a)), -440, ZW + 124 * sin(rad(a))), 'paint_grey', 0, r=(0, 90 - a, 0)) for a in range(-160, 200, 15)]
    for y in (-236, -646): p.cyl(134, 24, (X, y, ZW), 'y', 'paint_grey', 5, 48)
    p.cyl(126, 60, (X, -686, ZW), 'y', 'plastic_dark', 12, 48); p.box((120, 150, 76), (X + 60, -440, ZW + 142), 'paint_grey', 8, r=(0, 26, 0)); [p.box((40, 60, 40), (X + s * 100, y, ROOM + 138), 'paint_grey', 5) for s in (-1, 1) for y in (-300, -580)]
    p.cyl(24, 60, (X, -210, ZW), 'y', 'steel', 2, 24); p.tube(120, 104, 18, (X, -752, ZW), 'y', 'paint_yellow', 6, 48); [p.box((212, 10, 14), (X, -752, ZW), 'paint_yellow', 2, r=(0, a, 0)) for a in (0, 60, 120)]; p.cyl(24, 60, (X, -736, ZW), 'y', 'paint_yellow', 4, 24)
    p.mark((X + 122, -480, ZW + 40))
    p = m.part('deflector'); p.cyl(130, 110, (0, 560, SLAB - 170), 'x', 'cast_iron', 5, 48); p.cyl(24, 420, (0, 560, SLAB - 170), 'x', 'steel_bright', 2, 20); [p.box((14, 90, 230), (s * 90, 560, SLAB - 110), 'paint_dark', 3) for s in (-1, 1)]; p.mark((60, 480, SLAB - 150))


def governor(m):
    p = m.part('governor', (700, 120, ROOM + 330), None or (0, 0, 0))
    p.cyl(120, 34, (700, 120, ROOM + 330), 'x', 'cast_iron', 4, 48); [p.box((12, 40, 150), (724, 120 + 62 * cos(rad(a)), ROOM + 330 + 62 * sin(rad(a))), 'paint_yellow', 4, r=(a, 0, 0)) for a in (25, 205)]; p.cyl(30, 70, (712, 120, ROOM + 330), 'x', 'steel', 3, 28); p.mark((722, 60, ROOM + 420))
    p = m.part('govbase')
    [p.box((14, 90, 330), (700 + s * 42, 120, ROOM + 175), 'paint_dark', 3) for s in (-1, 1)]; p.box((170, 330, 16), (700, 120, ROOM + 8), 'paint_dark', 2); p.mark((750, 120, ROOM + 90))
    p = m.part('govswitch'); p.box((46, 70, 96), (752, 300, ROOM + 330), 'plastic_yellow', 5); p.cyl(5, 70, (752, 244, ROOM + 340), 'y', 'steel', 1, 12); p.cyl(11, 12, (752, 212, ROOM + 340), 'x', 'plastic_black', 2, 18); p.box((10, 20, 300), (752, 330, ROOM + 160), 'galvanized', 1); p.mark((776, 300, ROOM + 340))
    p = m.part('govrope'); [p.sweep([(700, y, PIT + 330), (700, y, ROOM + 330)], 6, 'rope', 8, straight=True) for y in (0, 240)]; p.mark((704, 0, 3300))
    p = m.part('tension', (700, 120, PIT + 330)); p.cyl(120, 26, (700, 120, PIT + 330), 'x', 'cast_iron', 4, 48); p.cyl(24, 60, (700, 120, PIT + 330), 'x', 'steel', 2, 20); p.mark((716, 60, PIT + 400))
    p = m.part('tensionarm'); p.box((20, 420, 34), (738, 250, PIT + 330), 'paint_dark', 3); p.box((120, 120, 150), (700, 480, PIT + 270), 'cast_iron', 6); p.box((40, 60, 80), (748, 120, PIT + 180), 'plastic_yellow', 4); p.mark((764, 480, PIT + 300))


def panel(m):
    cx, cz, y = 470, ROOM + 800, 926; W, H = 600, 980
    o = lambda x, z: (cx + x, cz + z)
    p = m.part('panel')
    p.box((W, 6, H), (cx, y + 18, cz), 'paint_light', 1); [p.box((W + 6, 220, 6), (cx, y - 92, cz + s * H / 2), 'paint_light', 1) for s in (-1, 1)]; [p.box((6, 220, H), (cx + s * W / 2, y - 92, cz), 'paint_light', 1) for s in (-1, 1)]
    p.box((W - 24, 3, H - 24), (cx, y + 8, cz), 'galvanized', 0); 
    for x in (-272, 272): p.box((36, 44, H - 40), (cx + x, y - 14, cz), 'plastic_grey', 1)
    for z in (186, -56, -262, 458): p.box((508, 44, 34), (cx, y - 14, cz + z), 'plastic_grey', 1)
    was, p.small = p.small, True
    for i, c in enumerate(('wire_red', 'wire_yellow', 'wire_blue')):
        p.sweep([(*o(-225 + i * 17, 0)[:1], y - 58, cz + 236), (cx - 225 + i * 17, y - 62, cz + 200), (cx - 214 + i * 13, y - 66, cz + 120), (cx - 214 + i * 13, y - 62, cz + 70)], 4, c, 6, 4); p.sweep([(cx - 214 + i * 13, y - 62, cz - 40), (cx - 214 + i * 13, y - 64, cz - 90), (cx - 226 + i * 13, y - 58, cz - 300), (cx - 226 + i * 13, y - 40, cz - 380)], 4, 'wire_black', 6, 4)
    for i in range(8): p.sweep([(cx + 16 + i * 26, y - 40, cz - 40), (cx + 16 + i * 26, y - 52, cz - 90), (cx - 20 + i * 30, y - 54, cz - 250), (cx - 20 + i * 30, y - 34, cz - 370)], 2.6, 'wire_white' if i % 2 else 'wire_blue', 5, 4)
    p.small = was; p.mark((cx + W / 2, y - 190, cz + 300))
    q = m.part('leaf'); q.box((W, 18, H), (cx - W - 8, y - 4, cz), 'paint_light', 3); q.box((26, 14, 90), (cx - 2 * W + 60, y - 18, cz), 'plastic_black', 3); q.box((W - 90, 4, H - 90), (cx - W - 8, y - 14, cz), 'paint_light', 1); q.mark((cx - W, y - 16, cz))
    q = m.part('breaker'); D.breaker(q, *o(-208, 300), y - 24, 3, 'C32'); q.mark((cx - 208, y - 66, cz + 304))
    q = m.part('phase'); D.module(q, *o(-152, 300), y - 24, 36, name='RST'); q.mark((cx - 152, y - 50, cz + 308))
    q = m.part('inverter'); D.inverter(q, *o(-46, 330), y, 138, 236, 118); q.mark((cx - 46, y - 96, cz + 396))
    q = m.part('transformer'); D.transformer(q, *o(170, 330), y - 26, 122, 104); q.mark((cx + 170, y - 62, cz + 330))
    q = m.part('contactor'); [D.contactor(q, *o(-216 + i * 50, 66), y - 24, n) for i, n in enumerate(('U', 'D'))]; q.mark((cx - 190, y - 80, cz + 72))
    q = m.part('overload'); D.overload(q, *o(-216, 2), y - 24); q.mark((cx - 216, y - 66, cz - 6))
    q = m.part('card'); D.card(q, *o(112, 66), y - 18, 250, 190); q.mark((cx + 118, y - 34, cz + 90))
    q = m.part('relay'); [D.relay(q, *o(-106 + i * 30, 66), y - 24) for i in range(3)]; q.mark((cx - 76, y - 62, cz + 66))
    q = m.part('bridge'); D.bridge(q, *o(-10, -170), y - 14); q.mark((cx - 10, y - 26, cz - 170))
    q = m.part('terminals'); strip(q, 26, (cx, y - 18, cz - 400), 18.5, (36, 50), 'plastic_grey'); D.breaker(q, *o(-200, -170), y - 24, 1, 'C10'); D.breaker(q, *o(-180, -170), y - 24, 1, 'C6'); D.contactor(q, *o(-120, -170), y - 24, 'BR'); D.fuses(q, *o(130, -170), y - 24, 4); q.mark((cx + 190, y - 40, cz - 392))
    p = m.part('mains'); p.box((90, 170, 250), (-800, -640, ROOM + 950), 'paint_light', 5); p.box((24, 60, 120), (-748, -640, ROOM + 970), 'plastic_red', 6); p.box((6, 120, 160), (-756, -640, ROOM + 960), 'plastic_yellow', 1); p.sweep([(-800, -640, ROOM + 1070), (-800, -640, ROOM + 1500)], 16, 'plastic_grey', 10, straight=True); p.mark((-734, -640, ROOM + 980))
    p = m.part('roomstop'); p.box((60, 90, 130), (-816, -440, ROOM + 950), 'plastic_yellow', 5); p.cyl(28, 34, (-770, -440, ROOM + 965), 'x', 'plastic_red', 6, 28); p.mark((-752, -440, ROOM + 965))


def shaft_items(m):
    L = SLAB - PIT - 70; zc = PIT + 10 + L / 2
    for k, s in (('rail_l', -1), ('rail_r', 1)):
        p = m.part(k); p.box((76, 15, L), (s * 738, -100, zc), 'steel_bright', 1); p.box((14, 118, L), (s * 782, -100, zc), 'steel', 1)
        for z in ((-85, UP - 85, SLAB - 120) if s > 0 else (-600, 600, 1800, 3000, 4200)):
            w = 60; p.box((w, 150, 90), (s * (790 + w / 2), -100, z), 'galvanized', 2); [p.box((22, 26, 34), (s * 772, -100 + d * 70, z), 'zinc', 2) for d in (-1, 1)]
        for z in (1300, 3700): [p.box((12, 90, 260), (s * 794, -100, z), 'steel_dark', 1)]
        p.mark((s * 700, -108, 3850 if s > 0 else 3000))
    p = m.part('rail_c')
    for s in (-1, 1): p.box((14, 62, L), (s * 540, 690, zc), 'steel_bright', 1); p.box((62, 12, L), (s * 566, 690, zc), 'steel', 1, r=(0, 0, 90)); [p.box((90, 240, 60), (s * 560, 830, z), 'galvanized', 2) for z in (-500, 1100, 2700, 4300)]
    p.mark((540, 656, 1500))
    p = m.part('tape'); p.box((50, 3, SLAB - 400), (690, 330, 2000 + 200), 'galvanized', 0); [p.box((60, 40, 16), (690, 330, z), 'galvanized', 1) for z in (-60, SLAB - 420)]; p.mark((700, 328, 3000))
    for i, z in enumerate((2130, 2130 + UP)): p = m.part(f'magnet_{i + 1}'); p.box((46, 14, 260), (690, 322, z), 'plastic_blue', 2); p.mark((700, 314, z))
    for k, z in (('limit_b', 60), ('limit_t', 4330)):
        p = m.part(k); p.box((56, 66, 110), (800, -270, z), 'plastic_yellow', 5); p.box((30, 24, 230), (828, -230, z), 'galvanized', 1); p.box((10, 100, 12), (764, -316, z + 26), 'steel', 2, r=(-24, 0, 0)); p.cyl(24, 18, (760, -362, z + 46), 'x', 'plastic_black', 3, 24); p.mark((772, -270, z))
    # counterweight: high while the car is low
    p = m.part('weight', (0, 690, 3600)); z0 = 2760; hh = 1700
    [p.box((58, 150, hh), (s * 470, 690, z0 + hh / 2), 'paint_dark', 3) for s in (-1, 1)]; p.box((1000, 150, 90), (0, 690, z0 + hh - 30), 'paint_dark', 4); p.box((1000, 150, 70), (0, 690, z0 + 20), 'paint_dark', 4)
    [p.box((880, 130, 84), (0, 690, z0 + 104 + i * 88), 'cast_iron' if i < 10 else 'concrete', 4) for i in range(15)]; [p.box((60, 100, 100), (s * 520, 690, z0 + z), 'cast_iron', 4) for s in (-1, 1) for z in (40, hh - 40)]; [p.cyl(9, 170, (x, 690, z0 + hh + 70), 'z', 'zinc', 1, 10) for x in (-45, -15, 15, 45)]
    p.box((220, 120, 40), (0, 690, z0 - 34), 'rubber', 4); p.mark((250, 614, 3500))
    # ropes: over the sheave, down to the car, down to the counterweight
    R = 292; dz = SLAB - 170; a1 = -14
    p = m.part('rope'); top = [(180 + R * cos(rad(a)), ZC + R * sin(rad(a))) for a in range(180, a1 - 1, -14)]
    side = [(560 + 137 * cos(rad(a)), dz + 137 * sin(rad(a))) for a in (24, 12, 0)]
    for i in range(4):
        x = -45 + i * 30; p.sweep([(x, y_, z_) for y_, z_ in top + side], 8, 'rope', 8, straight=True)
    p.mark((45, 180, ZC + R))
    p = m.part('rope_a', (0, -112, ZC)); [p.sweep([(-45 + i * 30, -112, 2400), (-45 + i * 30, -112, ZC)], 8, 'rope', 8, straight=True) for i in range(4)]; p.mark((45, -118, 3500))
    p = m.part('rope_b', (0, 697, dz)); [p.sweep([(-45 + i * 30, 697, z0 + hh + 130), (-45 + i * 30, 697, dz)], 8, 'rope', 8, straight=True) for i in range(4)]; p.mark((45, 690, 4650))


def car(m):
    p = m.part('car', (0, -100, 0)); Z = 2230
    [p.box((52, 130, 2640), (s * 610, -100, 960), 'paint_dark', 3) for s in (-1, 1)]; [p.box((1290, 30, 170), (0, -100 + d * 60, Z), 'paint_dark', 3) for d in (-1, 1)]; [p.box((1290, 30, 150), (0, -100 + d * 60, -270), 'paint_dark', 3) for d in (-1, 1)]
    p.box((1110, 1130, 60), (0, -105, -160), 'paint_dark', 4); p.box((240, 150, 40), (0, -100, Z + 100), 'steel_dark', 4); [(p.cyl(9, 150, (x, -112, 2350), 'z', 'zinc', 1, 10), p.box((24, 30, 70), (x, -112, 2415), 'cast_iron', 3)) for x in (-45, -15, 15, 45)]
    p.box((820, 5, 560), (0, -688, -420), 'galvanized', 0); [p.box((220, 180, 30), (x, -100, -350), 'steel', 3) for x in (-250, 250)]; p.mark((636, -100, 1250))
    p = m.part('cabin', parent='car')
    p.box((1080, 1080, 90), (0, -100, -70), 'paint_grey', 3); p.box((1050, 1050, 20), (0, -100, -12), 'cabin_floor', 0)
    [p.box((14, 338, 1990), (-533, -100 - 344 + i * 344, 995), 'stainless', 2) for i in range(3)]; [p.box((338, 14, 1990), (-344 + i * 344, 433, 995), 'stainless', 2) for i in range(3)]
    p.box((760, 6, 1000), (0, 424, 1300), 'steel_bright', 1); p.sweep([(-440, 380, 900), (440, 380, 900)], 17, 'steel_bright', 12, straight=True); [p.cyl(9, 50, (x, 402, 900), 'y', 'steel_bright', 1, 12) for x in (-380, 380)]
    p.box((8, 1010, 1900), (532, -100, 990), 'glass', 0); [p.box((26, 26, 1990), (532, y, 995), 'stainless', 2) for y in (-622, 422)]; [p.box((20, 1050, 34), (532, -100, z), 'stainless', 2) for z in (18, 1972)]
    [p.box((130, 26, 1990), (s * 466, -632, 995), 'stainless', 2) for s in (-1, 1)]; p.box((1080, 1080, 44), (0, -100, 2014), 'paint_light', 4); p.box((820, 26, 60), (0, -632, 2000), 'stainless', 2)
    [p.box((300, 300, 8), (x, y, 1988), 'light', 2) for x in (-250, 250) for y in (-340, 140)]; p.box((820, 60, 24), (0, -690, -10), 'aluminium', 1); p.mark((536, 220, 1300))
    p = m.part('cop', parent='car'); p.box((16, 190, 900), (-518, -470, 1260), 'steel_bright', 3); p.box((6, 120, 130), (-508, -470, 1580), 'display', 2); p.text('1', 80, (-503, -470, 1580), 'x', 'led_red', .5)
    [p.cyl(21, 12, (-506, -470 + (i % 2 - .5) * 84, 1420 - (i // 2) * 84), 'x', 'steel', 3, 22) for i in range(8)]; [p.cyl(12, 3, (-499, -470 + (i % 2 - .5) * 84, 1420 - (i // 2) * 84), 'x', 'light' if i == 2 else 'plastic_white', 0, 18) for i in range(8)]; p.cyl(22, 12, (-506, -470, 990), 'x', 'plastic_yellow', 3, 22); p.mark((-500, -470, 1330))
    for k, s in (('cardoor_l', -1), ('cardoor_r', 1)): p = m.part(k, parent='car'); p.box((400, 26, 1985), (s * 200, -692, 1000), 'stainless', 3); p.box((3, 28, 1960), (s * 2, -692, 1000), 'print_black', 0); p.mark((s * 200, -680, 1300))
    p = m.part('operator', parent='car'); p.box((1130, 14, 210), (0, -664, 2130), 'galvanized', 2); p.box((1080, 34, 24), (0, -690, 2086), 'aluminium', 2); p.cyl(48, 120, (330, -620, 2160), 'y', 'plastic_dark', 5, 28); p.cyl(40, 20, (330, -686, 2170), 'y', 'plastic_black', 3, 28); p.cyl(40, 20, (-420, -686, 2170), 'y', 'plastic_black', 3, 28); [p.box((750, 14, 5), (-45, -686, 2170 + d * 38), 'belt', 0) for d in (-1, 1)]; p.box((170, 70, 120), (120, -618, 2150), 'plastic_grey', 5); p.mark((330, -560, 2190))
    p = m.part('cam', parent='car'); p.box((26, 60, 520), (566, -560, 1560), 'paint_yellow', 6); p.box((60, 70, 90), (566, -500, 1700), 'plastic_black', 5); [p.box((12, 66, 14), (566, -528, z), 'steel', 2) for z in (1390, 1740)]; p.mark((582, -566, 1560))
    for k, s in (('safety_l', -1), ('safety_r', 1)): p = m.part(k, parent='car'); p.box((130, 150, 190), (s * 668, -100, -300), 'paint_red', 6); [p.box((52, 34, 196), (s * 728, -100 + d * 32, -300), 'steel_dark', 3) for d in (-1, 1)]; p.mark((s * 700, -178, -290))
    p = m.part('safetybar', parent='car'); p.cyl(12, 1300, (0, -30, -200), 'x', 'steel', 1, 14); p.box((16, 60, 40), (672, -10, -200), 'steel', 3); p.box((60, 40, 60), (690, 0, -200), 'cast_iron', 4); p.box((54, 50, 80), (420, 20, -210), 'plastic_yellow', 4); p.mark((448, 20, -200))
    p = m.part('shoe', parent='car'); [(p.box((70, 90, 130), (s * 690, -100, z), 'cast_iron', 5), p.box((36, 34, 134), (s * 716, -100, z), 'plastic_green', 1)) for s in (-1, 1) for z in (2330, -430)]; p.box((60, 60, 70), (690, -100, 2430), 'clear_dark', 5); p.mark((700, -146, 2330))
    p = m.part('sensor', parent='car'); p.box((150, 20, 20), (610, 270, 2130), 'galvanized', 1); [p.box((44, 40, 80), (690, 292, 2130 + d * 60), 'plastic_black', 4) for d in (-1, 1)]; [p.cyl(4, 6, (713, 292, 2150 + d * 60), 'x', 'led_green' if d < 0 else 'led_red', 1, 12) for d in (-1, 1)]; p.mark((714, 290, 2130))
    p = m.part('ramp', parent='car'); p.box((16, 60, 1500), (726, -362, 1000), 'galvanized', 2); [p.box((110, 40, 12), (672, -350, z), 'galvanized', 1) for z in (400, 1600)]; p.mark((736, -392, 1200))
    p = m.part('roofstop', parent='car'); p.box((130, 110, 90), (-250, 180, 2082), 'plastic_yellow', 6); p.cyl(26, 30, (-215, 180, 2140), 'z', 'plastic_red', 6, 26); p.cyl(16, 18, (-280, 180, 2134), 'z', 'plastic_black', 3, 20); [p.sweep([(x, 400, 2036), (x, 400, 2720)], 13, 'paint_yellow', 8, straight=True) for x in (-480, 0, 480)]; [p.sweep([(-480, 400, z), (480, 400, z)], 13, 'paint_yellow', 8, straight=True) for z in (2380, 2720)]; p.mark((-215, 180, 2158))


def landings(m):
    for n, z in ((1, 0), (2, UP)):
        p = m.part(f'door_{n}'); [p.box((60, 80, 2060), (s * 430, -930, z + 1030), 'stainless', 3) for s in (-1, 1)]; p.box((920, 80, 70), (0, -930, z + 2035), 'stainless', 3); p.box((840, 80, 26), (0, -782, z - 12), 'aluminium', 1)
        p.box((1500, 14, 190), (100, -792, z + 2130), 'galvanized', 2); p.box((1440, 26, 26), (100, -768, z + 2084), 'aluminium', 2); p.mark((-300, -760, z + 2160))
        for k, s in (('l', -1), ('r', 1)): p = m.part(f'door_{n}{k}'); p.box((404, 24, 2000), (s * 201, -778, z + 1004), 'stainless', 3); p.box((300, 10, 90), (s * 201, -764, z + 2050), 'galvanized', 2); [p.cyl(28, 16, (s * 201 + d * 110, -754, z + 2112), 'y', 'plastic_dark', 3, 24) for d in (-1, 1)]; p.box((3, 26, 1980), (s * 2, -778, z + 1004), 'print_black', 0); p.mark((s * 200, -764, z + 1200))
        p = m.part(f'lock_{n}'); p.box((190, 34, 74), (250, -742, z + 2190), 'plastic_yellow', 5); p.box((120, 16, 22), (120, -738, z + 2172), 'steel', 2); p.cyl(24, 18, (300, -714, z + 2150), 'y', 'plastic_black', 3, 24); p.box((44, 24, 40), (62, -742, z + 2160), 'steel_dark', 3); p.mark((250, -722, z + 2196))
        p = m.part(f'call_{n}'); p.box((130, 22, 330), (640, -944, z + 1150), 'steel_bright', 4); p.box((90, 5, 80), (640, -957, z + 1240), 'display', 1); p.text(str(n), 54, (640, -960.4, z + 1240), '-y', 'led_red', .5); [p.cyl(24, 12, (640, -958, z + 1130 - i * 72), 'y', 'steel', 3, 26) for i in range(2)]; [p.cyl(15, 3, (640, -965, z + 1130 - i * 72), 'y', 'light' if (n == 2 and i) or (n == 1 and not i) else 'plastic_white', 0, 22) for i in range(2)]; p.mark((640, -966, z + 1150))


def pit(m):
    for k, x, y in (('buffer_1', -250, -100), ('buffer_2', 250, -100), ('buffer_3', 0, 690)):
        p = m.part(k, (x, y, PIT + 262)); p.box((220, 220, 20), (x, y, PIT + 10), 'paint_dark', 3); p.cyl(74, 230, (x, y, PIT + 135), 'z', 'paint_dark', 4, 36); p.box((190, 190, 14), (x, y, PIT + 255), 'paint_dark', 3); p.spring(66, 14, 330, 5, (x, y, PIT + 427), 'z', 'paint_yellow', 8, 16); p.cyl(78, 16, (x, y, PIT + 592), 'z', 'paint_dark', 3, 36); p.mark((x + 40, y - 60, PIT + 450))
    p = m.part('pitstop'); p.box((110, 60, 170), (560, 918, PIT + 760), 'plastic_yellow', 6); p.cyl(30, 36, (560, 872, PIT + 790), 'y', 'plastic_red', 6, 30); p.sweep([(560, 935, PIT + 850), (560, 935, 400)], 11, 'plastic_grey', 8, straight=True); p.mark((560, 850, PIT + 790))
    p = m.part('ladder'); [p.box((14, 24, 1500), (-800, y, PIT + 760), 'galvanized', 2) for y in (-620, -300)]; [p.cyl(11, 320, (-800, -460, PIT + 120 + i * 270), 'y', 'galvanized', 1, 12) for i in range(6)]; p.mark((-790, -460, PIT + 900))
    p = m.part('pitlight'); p.box((60, 60, 120), (-300, 916, PIT + 860), 'light', 14); p.box((90, 30, 150), (-300, 938, PIT + 860), 'plastic_dark', 6); p.mark((-300, 880, PIT + 860))
    # the travelling cable: down from the car, round, and up to the wall
    B = -620
    p = m.part('cable_c', (480, 380, -200)); p.box((60, 8, abs(B + 200)), (480, 380, (B - 200) / 2), 'rubber', 2); p.mark((480, 374, -400))
    p = m.part('cable_u'); p.ext([(640 + 163 * cos(rad(a)), B + 163 * sin(rad(a))) for a in range(180, 361, 12)] + [(640 + 155 * cos(rad(a)), B + 155 * sin(rad(a))) for a in range(360, 179, -12)], 60, (0, 380, 0), 'y', 'rubber', 0); p.mark((640, 350, B - 160))
    p = m.part('cable_w', (800, 380, 2200)); p.box((8, 60, 2200 - B), (799, 380, (2200 + B) / 2), 'rubber', 2); p.mark((804, 380, 1500))


def build():
    m = Model('elevator', scale=.001); m.camera(az=-28, el=13, aspect=.75, fill=.55, ao=2048)
    building(m); machine(m); governor(m); panel(m); shaft_items(m); car(m); landings(m); pit(m)
    near = ['rail_r', 'govrope', 'limit_t', 'limit_b', 'tape', 'magnet_1', 'magnet_2']  # they stand between the reader and the subject
    m.view('machine-room', ['bed', 'gearbox', 'sheave', 'motor', 'brake', 'governor', 'govbase', 'govswitch', 'mains', 'panel'], az=-34, el=19)
    m.view('panel', ['panel', 'breaker', 'inverter', 'card', 'terminals'], az=-70, el=6)
    m.view('shaft', ['weight', 'rope_a', 'rope_b', 'magnet_2', 'limit_t', 'deflector'], az=-14, el=6)
    m.view('car', ['car', 'cabin', 'operator', 'shoe', 'safety_r', 'cardoor_r'], az=-22, el=9, hide=near + ['tape'])
    m.view('landing', ['door_2', 'door_2l', 'door_2r', 'lock_2'], az=46, el=7, fit=.94, hide=near + ['rope_a', 'rope_b', 'weight', 'rail_c', 'cable_w', 'ramp', 'shoe', 'roofstop'])
    m.view('pit', ['buffer_1', 'buffer_2', 'buffer_3', 'tension', 'tensionarm', 'pitstop', 'ladder', 'safety_r'], az=-20, el=13, hide=['rail_r', 'limit_b', 'ramp'])
    # one trip up and back: call, locks, brake, travel, level, doors
    a, b, c, d = 1.7, 5.5, 9.4, 13.0
    go = lambda up, deg=None: hold((0,), (a,), (b, (0, 0, up)), (c, (0, 0, up)), (d,), (13.4,)) if deg is None else hold((0,), (a, None, ((1, 0, 0), 0)), (b, None, ((1, 0, 0), deg)), (c, None, ((1, 0, 0), deg)), (d, None, ((1, 0, 0), 0)), (13.4,))
    la, lb = ZC - 2400, (SLAB - 170) - 4590; lc, lw = 420, 2820
    st = lambda k, mv=0: [(t, (0, 0, mv * f), None, (1, 1, 1 + (k - 1) * f)) for t, f in ((0, 0), (a, 0), (b, 1), (c, 1), (d, 0), (13.4, 0))]
    door = lambda s: hold((0,), (5.9,), (6.9, (s * 385, 0, 0)), (8, (s * 385, 0, 0)), (9,), (13.4,))
    on = lambda *w: glow((0, 0), *[q for t0, t1 in w for q in ((t0, .75), (t1, 0))], (13.4, 0))
    turn = lambda r: -math.degrees(UP / r)
    m.clip('work', 13.4, {'car': go(UP), 'weight': go(-UP), 'sheave': go(0, turn(284)), 'governor': go(0, turn(120)), 'tension': go(0, turn(120)),
                          'rope_a': st((la - UP) / la), 'rope_b': st((lb + UP) / lb), 'cable_c': st((lc + UP / 2) / lc, UP), 'cable_u': go(UP / 2), 'cable_w': st((lw - UP / 2) / lw),
                          'cardoor_l': door(-1), 'cardoor_r': door(1), 'door_2l': door(-1), 'door_2r': door(1),
                          'call_2': on((.3, 5.7)), 'lock_1': on((.9, 1.6)), 'lock_2': on((.9, 1.6)), 'contactor': on((1.5, 5.5), (9.2, 13)), 'brake': on((1.6, 5.5), (9.3, 13)), 'sensor': on((4.6, 5.6), (12.2, 13)), 'magnet_2': on((4.8, 5.6)), 'magnet_1': on((12.4, 13))})
    return m
