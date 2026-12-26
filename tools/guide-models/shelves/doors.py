"""Doors: landing doors, car doors and what moves and guards them."""
from shelves._common import *


def automatic(m): from parts import doors as c; m.borrow(c, None)
def lock(m): from parts import door_lock as c; m.borrow(c, None)
def cam(m): from parts import cam as c; m.borrow(c, None)


def frame(p, w, h, t, d, mat, z=0):
    """A door frame round an opening w × h: jambs and head of face `t`, depth `d`."""
    for s in (-1, 1): p.box((t, d, h), (s * (w + t) / 2, 0, h / 2 + z), mat, 2); p.box((t * .46, d * .5, h), (s * (w / 2 + t * .1), d * .3, h / 2 + z), mat, 2)
    p.box((w + 2 * t, d, t), (0, 0, h + t / 2 + z), mat, 2); p.box((w, d * .5, t * .5), (0, d * .3, h - t * .1 + z), mat, 2)
    p.box((w + 2 * t, d + 30, 16), (0, -6, 8 + z), 'aluminium', 1.4); p.small = True; [p.box((w - 10, 3, 2), (0, -20 + i * 14, 17 + z), 'print_black', 0) for i in range(3)]; p.small = False


def semi(m):
    """The hinged landing door: steel leaf, narrow glass, buried handle; open a little on the shaft."""
    m.camera(az=-62, el=11); W, H = 700, 2000
    p = m.part('frame'); frame(p, W, H, 90, 150, 'beige')
    p.box((58, 6, 150), (W / 2 + 46, -78, 1120), 'stainless', 1.6); p.cyl(14, 8, (W / 2 + 46, -83, 1095), 'y', 'plastic_white', 1.4, 36); p.cyl(11, 10, (W / 2 + 46, -83, 1095), 'y', 'led_red', 1, 36); p.box((36, 2, 40), (W / 2 + 46, -82, 1155), 'display', .6); p.text('G', 26, (W / 2 + 46, -83.4, 1155), '-y', 'led_red', .1)
    p = m.part('leaf')
    with Placed(p, -W / 2 + 6, -52, 22, -34):
        w = W - 12; x = w / 2
        p.box((w, 42, H - 30), (x, 0, H / 2 - 15), 'beige', 3); p.cutbox((104, 90, 1180), (x, 0, 1130))
        for s in (-1, 1):
            p.box((14, 50, 1208), (x + s * 58, 0, 1130), 'stainless', 1.4)
            p.box((130, 50, 14), (x, 0, 1130 + s * 597), 'stainless', 1.4)
        p.box((104, 8, 1180), (x, 0, 1130), 'glass_door', .4)
        p.box((44, 5, 190), (w - 52, -22, 1040), 'plastic_black', 3); p.box((30, 3, 160), (w - 56, -23.4, 1040), 'print_black', 2); p.box((9, 9, 170), (w - 36, -25, 1040), 'stainless', 3)
        p.box((w - 60, 2, 150), (x, -21.6, 96), 'stainless', .6)
    p = m.part('pump')  # its closer above
    p.box((210, 34, 46), (60, -94, H + 30), 'paint_grey', 4); p.box((190, 7, 14), (-62, -128, H + 2), 'steel', 2, r=(0, 0, 28))
    p = m.part('hinge'); [p.cyl(12, 110, (-W / 2 + 4, -74, z), 'z', 'steel', 2, 28) for z in (330, 1040, 1760)]


def folding(m):
    """The bus-type car door: four stainless leaves folding to the sides under their header."""
    m.camera(az=-60, el=13); W, H = 800, 1900
    p = m.part('header'); p.box((W + 190, 150, 24), (0, 40, H + 160), 'galvanized', 2); p.box((W + 190, 12, 150), (0, 112, H + 90), 'galvanized', 2); p.box((W + 60, 52, 34), (0, -6, H + 26), 'aluminium', 2); p.box((W + 60, 20, 10), (0, -6, H + 6), 'print_black', .5)
    p = m.part('drive'); p.cyl(44, 120, (190, 40, H + 94), 'x', 'paint_dark', 4, 48); p.box((70, 80, 84), (96, 44, H + 92), 'aluminium', 6); p.box((170, 60, 76), (-150, 62, H + 96), 'plastic_dark', 4); label(p, 80, 30, (-150, 31, H + 100)); p.text('VVVF', 20, (-150, 30.4, H + 99), '-y')
    p.cyl(34, 16, (-330, 26, H + 88), 'y', 'nylon', 2, 48); p.cyl(34, 16, (330, 26, H + 88), 'y', 'nylon', 2, 48)
    for s in (-1, 1): p.box((660, 12, 3), (0, 26, H + 88 + s * 34), 'belt', .6)
    p = m.part('leaves'); w = 204; a = 40
    for s in (-1, 1):
        # outer leaf hinged at the side, inner leaf coming back to the track
        x0 = s * (W / 2 + 4); c, q = cos(rad(a)), sin(rad(a))
        for i in (0, 1):
            cx = x0 - s * w * c * (i + .5); cy = -6 - w * q * (.5); turn = (a if i == 0 else -a) * s
            with Placed(p, cx, cy, 24, turn):
                p.box((w - 8, 24, H - 30), (0, 0, H / 2 - 10), 'stainless', 3); p.cutbox((96, 60, 900), (0, 0, 1200))
                for t in (-1, 1): p.box((9, 30, 912), (t * 50, 0, 1200), 'plastic_black', 2); p.box((108, 30, 9), (0, 0, 1200 + t * 452), 'plastic_black', 2)
                p.box((94, 6, 898), (0, 0, 1200), 'glass_door', .3)
                if i: p.box((14, 40, H - 40), (-s * (w / 2 - 2), 0, H / 2 - 10), 'rubber', 5)
        p.cyl(8, H - 40, (x0 - s * w * c, -6 - w * q - 2, H / 2 + 10), 'z', 'rubber', 2, 20); p.cyl(10, H - 20, (x0, -8, H / 2 + 16), 'z', 'aluminium', 2, 20)
    p = m.part('side'); [p.box((46, 90, H + 150), (s * (W / 2 + 48), 34, H / 2 + 76), 'stainless', 3) for s in (-1, 1)]
    p = m.part('sill'); p.box((W + 190, 110, 20), (0, -4, 10), 'aluminium', 2); p.box((W, 16, 3), (0, -6, 20.6), 'print_black', .3)


def closer(m):
    """The landing door's pump: it pulls the leaf shut and brakes its last centimetres."""
    m.camera(az=-56, el=24)
    p = m.part('body'); p.ext(rrect(272, 58, 13, 6), 50, (0, 0, 25), 'z', 'paint_grey', 4, seg=3)
    for s in (-1, 1): p.cyl(19, 14, (s * 138, 0, 25), 'x', 'steel_dark', 2, 40); p.cyl(8, 4, (s * 146, 0, 25), 'x', 'steel', .8, 6)
    [p.bolt(9, (x, -29, 25 + dz), 'y', -1, 'cap', washer=False) for x in (-112, 112) for dz in (-14, 14)]; [p.cyl(5.2, 3, (x, -29.6, 25), 'y', 'brass', .5, 24) for x in (74, 88)]; [p.box((7, .8, 1.2), (x, -31.2, 25), 'print_black', 0) for x in (74, 88)]
    label(p, 96, 26, (-24, -29.2, 25), mat='aluminium'); p.text('DOOR CLOSER', 9.4, (-24, -29.9, 30), '-y'); p.text('EN 81-20', 7, (-24, -29.9, 19), '-y')
    p = m.part('arm'); p.cyl(17, 16, (54, 0, 57), 'z', 'steel', 1.6, 40); p.cyl(9, 26, (54, 0, 62), 'z', 'steel_bright', 1.2, 6)
    p.ext([(44, -13), (64, -13), (68, 8), (-62, 176), (-84, 184), (-94, 170), (-80, 156)], 9, (0, 0, 60), 'z', 'steel', 1.6); p.cyl(14, 14, (-80, 172, 60), 'z', 'steel', 1.4, 36)
    p.cyl(17, 22, (-80, 172, 80), 'z', 'nylon', 2.4, 44); p.cyl(6, 32, (-80, 172, 78), 'z', 'steel_bright', 1, 24)
    p = m.part('catch')  # the hook on the leaf that the roller runs in
    with Placed(p, -176, 120, 0, 24): p.box((70, 60, 7), (0, 0, 3.5), 'galvanized', 1.2); p.box((7, 60, 78), (-31, 0, 42), 'galvanized', 1.2); p.box((56, 60, 7), (-6, 0, 82), 'galvanized', 1.2); [p.bolt(8, (12, y, 7), 'z') for y in (-16, 16)]
    p = m.part('spare')  # a tube pump of the older kind in front
    with Placed(p, 34, -118, 0, 8):
        p.cyl(17, 208, (0, 0, 18), 'x', 'can_red', 2, 48); p.cyl(18.4, 16, (-104, 0, 18), 'x', 'steel_dark', 2, 48); p.cyl(18.4, 16, (104, 0, 18), 'x', 'steel_dark', 2, 48); p.cyl(7, 92, (154, 0, 18), 'x', 'steel_bright', 1, 28)
        for x in (-124, 208): p.tube(12, 6, 11, (x, 0, 18), 'z', 'steel', 1.2, 32)
        p.box((14, 12, 11), (-114, 0, 18), 'steel', 1)


def curtain(m):
    """A light curtain: a bar on each door edge, its beams between them, and the round photocell."""
    m.camera(az=-58, el=13); H = 560
    ends = [(-150, 30), (150, -30)]
    p = m.part('bars')
    for i, (x, y) in enumerate(ends):
        s = 1 if i == 0 else -1
        with Placed(p, x, y, 0, -11.3):
            p.box((30, 40, H), (0, 0, H / 2 + 6), 'aluminium', 2); p.box((6, 26, H - 24), (s * 13.6, 0, H / 2 + 6), 'plastic_black', 1.2); p.box((34, 44, 16), (0, 0, 8), 'plastic_black', 2.4); p.box((34, 44, 16), (0, 0, H + 4), 'plastic_black', 2.4)
            p.small = True; [p.cyl(4.2, 3, (s * 17, 0, 46 + k * 33), 'x', 'led_red' if k % 2 else 'print_black', .5, 20) for k in range(15)]; p.small = False
            p.sweep([(0, 6, H + 8), (0, 10, H + 34), (s * -26, 30, H + 44), (s * -58, 54, H + 18), (s * -66, 60, H - 60), (s * -66, 60, 80), (s * -76, 52, 8), (s * -40, 90, 5)], 4, 'wire_black', 12)
    p = m.part('beams'); a, b = V((-134, 27, 0)), V((134, -27, 0)); p.small = True
    for k in range(0, 14): z = 79 + k * 33; [p.sweep([a + V((0, 0, z)), b + V((0, 0, z + d))], 1.1, 'beam', 6, straight=True) for d in ((0, 66) if k % 2 and k < 11 else (0,))]
    p = m.part('eye')
    for x, y, t in ((-34, -150, 30), (64, -176, -20)):
        with Placed(p, x, y, 0, t):
            p.cyl(19, 62, (0, 6, 24), 'y', 'plastic_black', 1.6, 44); p.tube(24, 19, 9, (0, -8, 24), 'y', 'plastic_dark', 1, 6); p.cyl(24, 7, (0, -28, 24), 'y', 'plastic_dark', 1.8, 48); p.cyl(17, 3, (0, -32, 24), 'y', 'can_red', 1, 44); p.cyl(12, 2, (0, -34, 24), 'y', 'black_gloss', .6, 40)
            p.sweep([(0, 36, 24), (0, 60, 22), (14, 84, 8), (40, 100, 4)], 3, 'wire_black', 10)


def parts(m):
    """What wears in a door: its hanger and rollers, belt and pulley, bottom shoes and buried handle."""
    m.camera(az=-62, el=16)
    p = m.part('hanger')
    p.box((300, 7, 150), (0, 30, 128), 'galvanized', 2); p.box((300, 44, 7), (0, 11, 56), 'galvanized', 1.6)
    for x in (-104, 104):
        p.cyl(36, 17, (x, 12, 178), 'y', 'nylon', 2.4, 64); p.tube(37.4, 33, 6, (x, 12, 178), 'y', 'nylon', .8, 64); p.cyl(14, 22, (x, 12, 178), 'y', 'steel_bright', 1.2, 44); p.bolt(11, (x, 1, 178), 'y', -1, washer=False)
        p.cyl(16, 13, (x, 14, 102), 'y', 'steel', 1.6, 48); p.bolt(9, (x, 8, 102), 'y', -1, washer=False)
        [p.bolt(10, (x + d, 6, 60), 'z') for d in (-22, 22)]
    p.box((150, 4, 40), (0, 24.6, 128), 'plastic_dark', 1)
    p = m.part('foot'); p.box((330, 40, 9), (0, 14, 4.6), 'aluminium', 1.2)
    p = m.part('pulley')
    with Placed(p, 176, -96, 0, 16):
        N = 32; r = 46; pts = [(r + (3 if k % 4 in (1, 2) else 0)) * V((cos(2 * pi * k / (N * 4)), sin(2 * pi * k / (N * 4)))) for k in range(N * 4)]
        p.ext([(v.x, v.y) for v in pts], 20, (0, 0, 52), 'y', 'aluminium', .3); [p.cyl(53, 3, (0, s * 12, 52), 'y', 'aluminium', .8, 64) for s in (-1, 1)]; p.cyl(16, 34, (0, 0, 52), 'y', 'steel_bright', 1.4, 40); p.cyl(7, 36, (0, 0, 52), 'y', 'print_black', .3, 24)
    p = m.part('belt'); # a coil of toothed belt
    with Placed(p, 60, -160, 0, 0):
        P = [((30 + .19 * k) * cos(k * .11), (30 + .19 * k) * sin(k * .11)) for k in range(190)]
        p.ext(P + [(x * (1 - 3.4 / math.hypot(x, y)), y * (1 - 3.4 / math.hypot(x, y))) for x, y in P[::-1]], 20, (0, 0, 10), 'z', 'belt', .2)
    p = m.part('shoes')
    for x, y, t in ((-128, -104, 22), (-62, -156, -12)):
        with Placed(p, x, y, 0, t): p.box((74, 26, 6), (0, 0, 40), 'galvanized', 1); p.box((60, 13, 40), (0, 0, 20), 'nylon_green' if t > 0 else 'plastic_black', 3); p.box((66, 20, 15), (0, 0, 30), 'nylon_green' if t > 0 else 'plastic_black', 2.4); [p.bolt(7, (d, 0, 43), 'z', head='pan', washer=False) for d in (-28, 28)]


def landing(m):
    """The place itself: a landing entrance with its doors, call plate and indicator."""
    m.camera(az=-60, el=12, pad=1.06); W, H = 900, 2100
    p = m.part('wall')
    for x0, x1, z0, z1 in ((-W / 2 - 560, -W / 2 - 80, 0, 2480), (W / 2 + 80, W / 2 + 640, 0, 2480), (-W / 2 - 80, W / 2 + 80, H + 90, 2480)): p.box((x1 - x0, 170, z1 - z0), ((x0 + x1) / 2, 85, (z0 + z1) / 2), 'stone', 2)
    p.small = True
    for z in (675, 1350, 2025): p.box((476, 1.4, 6), (-W / 2 - 320, -.4, z), 'concrete_cut', 0); p.box((556, 1.4, 6), (W / 2 + 360, -.4, z), 'concrete_cut', 0)
    p.small = False
    p = m.part('ground'); p.box((W + 1200, 1000, 60), (40, -330, -30), 'tile', 4); p.small = True; [p.box((W + 1196, 4, 1), (40, y, .4), 'concrete', 0) for y in (-250, -580)]; [p.box((4, 996, 1), (x, -330, .4), 'concrete', 0) for x in (-560, 40, 640)]; p.small = False
    p = m.part('frame'); [p.box((80, 200, H), (s * (W / 2 + 40), 74, H / 2), 'stainless', 2) for s in (-1, 1)]; p.box((W + 160, 200, 90), (0, 74, H + 45), 'stainless', 2); p.box((W, 90, 12), (0, 10, 4), 'aluminium', 1); p.box((240, 6, 70), (0, -28, H + 45), 'black_gloss', 3); p.text('3', 56, (30, -31.6, H + 45), '-y', 'led_red', .2); p.ext([(-60, H + 28), (-24, H + 28), (-42, H + 62)], 1, (0, -31.6, 0), 'y', 'led_red', 0)
    p = m.part('doors'); [p.box((W / 2 - 24, 34, H - 6), (s * (W / 4 + 22), 86, H / 2), 'stainless', 2) for s in (-1, 1)]
    p = m.part('behind'); p.box((120, 10, H - 6), (0, 130, H / 2), 'light', 0)
    p = m.part('call'); x = W / 2 + 270; p.ext(rrect(140, 330, 14), 14, (x, -8, 1160), 'y', 'stainless', 2.4); p.box((92, 3, 92), (x, -16, 1250), 'black_gloss', 2); p.text('3', 66, (x + 10, -18.2, 1250), '-y', 'led_red', .2)
    for z, g in ((1140, 'led_blue'), (1060, 'plastic_white')): p.tube(27, 22, 8, (x, -17, z), 'y', g, 1, 48); p.cyl(21, 10, (x, -18, z), 'y', 'stainless', 2, 48)
    for z, s in ((1140, 1), (1060, -1)): p.ext([(x - 9, z - s * 7), (x + 9, z - s * 7), (x, z + s * 9)], 1, (0, -23.4, 0), 'y', 'print_black', 0)
