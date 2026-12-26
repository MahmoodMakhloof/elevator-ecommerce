"""Machine room: what the traction shelf sells."""
from shelves._common import *


def gearless(m):
    """A permanent-magnet machine: flat motor, sheave on its front, two block brakes on the rim."""
    m.camera(az=-56, el=15); H = 290
    p = m.part('body'); R = 235
    p.cyl(R, 170, (0, 95, H), 'y', 'paint_body', 7, 96); p.cyl(R - 34, 26, (0, 190, H), 'y', 'paint_body', 5, 80); p.cyl(70, 60, (0, 226, H), 'y', 'plastic_black', 6, 48)
    for i in range(72):
        a = 5 * i
        if 226 < a < 314 or 24 < a % 180 < 0: continue
        c = V((cos(rad(a)), 0, sin(rad(a)))) * (R + 9); p.box((22, 132, 5), (c.x, 95, H + c.z), 'paint_body', .8, r=(0, -a, 0))
    for s in (-1, 1):
        p.ext([(s * 60, 0), (s * 262, 0), (s * 262, 26), (s * 214, 40), (s * 170, 150), (s * 60, 110)][::s], 150, (0, 95, 0), 'y', 'paint_body', 5)
        for y in (50, 140): p.bolt(20, (s * 238, y, 26), 'z')
    p.box((420, 170, 24), (0, 95, 12), 'paint_body', 3)
    m.part('disc').lathe([(60, -9), (R - 8, -9), (R - 8, 9), (60, 9)], (0, -4, H), 'y', 'steel_bright', 110, b=1.2)
    p = m.part('sheave'); grooved(p, 165, 5, 22, (0, -92, H), 'y', 'steel', inner=140)
    p.lathe([(36, -70), (74, -70), (80, -58), (140, -58), (141, -62), (141, 62), (140, 40), (80, 40), (74, 62), (36, 62)], (0, -92, H), 'y', 'paint_yellow', 90, b=1.5)
    p.lathe([(0, -8), (36, -8), (36, 8), (0, 8)], (0, -168, H), 'y', 'steel_bright', 56, b=2); [p.bolt(11, c, 'y', -1, 'cap', washer=False) for c in p.ring(6, 56, (0, -163, H), 'y', 30)]
    for c in p.ring(6, 110, (0, -120, H), 'y'): p.cyl(17, 7, (c[0], -149, c[2]), 'y', 'print_black', 0, 32)
    p = m.part('brakes')
    for s in (-1, 1):
        with Placed(p, s * 188, -8, H + 158, tilt=(0, s * 40, 0)):
            p.box((126, 96, 74), (0, 0, 20), 'plastic_black', 6); p.box((132, 60, 22), (0, 0, -20), 'cast_iron', 3); p.box((96, 44, 14), (0, 0, -36), 'friction', 2); p.cyl(30, 12, (0, 0, 62), 'z', 'paint_dark', 2, 40)
            [p.bolt(10, (x, y, 57), 'z', head='cap', washer=False) for x in (-50, 50) for y in (-36, 36)]; label(p, 60, 26, (0, -48.4, 20), mat='aluminium')
            p.box((14, 20, 66), (-s * 34, -30, 88), 'paint_red', 3)
    p.cyl(7, 250, (0, -40, H + 262), 'x', 'paint_red', 1.5, 20)
    p.cyl(8, 150, (0, -40, H + 336), 'z', 'paint_red', 2, 20); p.cyl(15, 40, (0, -40, H + 424), 'z', 'plastic_black', 5, 28)
    p = m.part('box'); p.box((120, 110, 130), (0, 130, H + 292), 'paint_grey', 6); p.box((112, 6, 118), (0, 74, H + 292), 'paint_grey', 2); [p.bolt(6, (x, 71, H + 292 + z), 'y', -1, 'pan', washer=False) for x in (-48, 48) for z in (-50, 50)]
    p.box((60, 1, 34), (0, 70.4, H + 300), 'plastic_yellow', .3); p.ext([(-9, -12), (9, -12), (0, 4)], .6, (0, 69.6, H + 304), 'y', 'print_black', 0)
    for i in (-1, 1): p.cyl(12, 24, (72, 130 + i * 26, H + 286), 'x', 'plastic_black', 2, 24); p.sweep([(80, 130 + i * 26, H + 286), (130, 130 + i * 26, H + 280), (196, 180 + i * 16, H + 200), (250, 220 + i * 10, H - 40), (268, 240 + i * 10, 10)], 8, 'wire_black', 12)
    p = m.part('plate'); p.box((300, 12, 52), (0, 12, 28), 'paint_body', 3); p.box((150, 2, 36), (0, 5.4, 29), 'aluminium', .6)
    for i, t in enumerate(('GEARLESS PMSM', '6.0 kW  630 kg  1.0 m/s')): p.text(t, 13 if not i else 10, (0, 4, 38 - i * 17), '-y')


def room(m):
    """The place itself: the machine room with its machine, governor and panel (from the lift's own model)."""
    from parts import elevator
    m.borrow(elevator, ['room', 'bed', 'gearbox', 'sheave', 'brake', 'motor', 'governor', 'govbase', 'govswitch', 'panel', 'leaf', 'breaker', 'phase', 'inverter', 'transformer', 'contactor', 'overload', 'card', 'relay', 'bridge', 'terminals', 'mains', 'roomstop', 'rope'])
    n = m.parts['elevator.rope'].prims  # the ropes end under the floor: only what shows above it
    m.parts.pop('elevator.rope'); [bpy.data.objects.remove(o[0]) for o in n]
    m.camera(az=-40, el=22, fill=.45, pad=1.04)


def geared(m):
    """The whole worm-geared machine as it is sold: motor, brake, gearbox and sheave on one bed (from the lift's own model)."""
    from parts import elevator
    m.borrow(elevator, ['bed', 'gearbox', 'sheave', 'brake', 'motor']); m.camera(az=-36, el=17)


def wheel(p, R, n, pitch, mat, face, bore=26, spokes=6, w=None):
    """A rope wheel on its axle, axis along x, standing at the origin on its rim."""
    c = (0, 0, R); w = n * pitch / 2 + 6; grooved(p, R, n, pitch, c, 'x', mat, inner=R - pitch * 1.9)
    r1 = R - pitch * 1.9; h = bore * 2.1
    if spokes:
        p.lathe([(bore, -w * 1.1), (h, -w * 1.1), (h + 4, -w * .5), (r1 + 1, -w * .34), (r1 + 1, w * .34), (h + 4, w * .5), (h, w * 1.1), (bore, w * 1.1)], c, 'x', face, 90, b=1.4)
        q = (r1 + h) / 2; [p.hole((r1 - h) * .33, 200, (0, q * cos(rad(a)), R + q * sin(rad(a))), 'x', n=40) for a in (360 / spokes * i + 18 for i in range(spokes))]
    else: p.lathe([(bore, -w), (r1 + 1, -w), (r1 + 1, w), (bore, w)], c, 'x', face, 90, b=2)
    return c, w


def sheaves(m):
    m.camera(az=-40, el=13)
    p = m.part('traction')
    with Placed(p, -70, 70, 0, 20): c, w = wheel(p, 265, 5, 24, 'steel', 'cast_iron', 38, 6); [p.bolt(14, (w * 1.1, 64 * cos(rad(a)), 265 + 64 * sin(rad(a))), 'x') for a in range(0, 360, 60)]
    p = m.part('deflector')
    with Placed(p, 175, -120, 0, 6):
        c, w = wheel(p, 165, 4, 24, 'steel', 'paint_yellow', 30, 5); p.cyl(24, 210, c, 'x', 'steel_bright', 2.5, 40)
        for s in (-1, 1): p.tube(30, 24, 8, (s * (w * 1.1 + 5), 0, 165), 'x', 'steel_bright', .6, 40)
    p = m.part('nylon')
    with Placed(p, -190, -190, 0, 34):
        c, w = wheel(p, 105, 3, 20, 'nylon', 'nylon', 24, 0); p.tube(34, 14, w * 2 + 6, c, 'x', 'steel_bright', 1, 40); p.tube(27, 21, w * 2 + 7, c, 'x', 'print_black', .4, 40)


def ropes(m):
    from parts.ropes import strand
    m.camera(az=-46, el=20); R = 250
    p = m.part('drum')
    with Placed(p, 0, 60, 0, 14):
        for s in (-1, 1):
            p.tube(R, 34, 20, (s * 128, 0, R), 'x', 'wood', 1.6, 80); p.tube(R + .8, R - 8, 6, (s * 128, 0, R), 'x', 'steel_dark', .4, 80)
            p.small = True; [p.box((1, .8, 2 * (R * R - (a * 62 - 217) ** 2) ** .5 - 20), (s * 138.2, a * 62 - 217, R), 'wood_dark', 0) for a in range(8)]; p.small = False  # the boards' joints
            [p.bolt(13, (s * 138, 92 * cos(rad(a)), R + 92 * sin(rad(a))), 'x', s) for a in range(45, 360, 90)]
        p.cyl(96, 240, (0, 0, R), 'x', 'wood_dark', 1, 48)
        d = 17; k = 14
        for r_, n0, n1, off in ((168, 0, k, 0), (183, 0, k - 1, .5), (198, 0, 5, 0)):
            for i in range(n0, n1):
                x = -118 + (i + off) * d; p.sweep([(x, r_ * cos(2 * pi * j / 80), R + r_ * sin(2 * pi * j / 80)) for j in range(80)], d / 2 - .1, 'rope', 12, closed=True, straight=True)
        x = -118 + 5 * d; p.sweep([(x, 198 * cos(rad(a)), R + 198 * sin(rad(a))) for a in range(150, 262, 8)] + [(x + 6, -80, 34), (x + 18, -140, 12), (x + 30, -200, 9), (x + 34, -236, 9)], d / 2 - .1, 'rope', 14, res=3)
        # its end opened: fibre core and eight strands of wires
        o = V((x + 34, -236, 9)); dr = V((.16, -1, .0)).normalized(); side = dr.cross(V((0, 0, 1))).normalized()
        def pts(c, z): u = 1 + .85 * max(0, z / 70) ** 1.6; q = o + dr * z + (side * c.x + V((0, 0, 1)) * c.y) * u; return (q.x, q.y, max(3, q.z))
        for i in range(8): strand(p, pts, 5.9, 2.5, 2 * pi * i / 8, 110, 0, 74, 7, 'steel_bright')
        p.sweep([o, o + dr * 90], 3.4, 'paper', 10, straight=True)
    p = m.part('tag'); label(p, 118, 84, (0, 0, 0), mat='print_white')
    moved(p, 0, at(0, 60, 0, 14) @ at(139.4, 0, R + 160, 0, (0, 0, 90)))
    for i, t in enumerate(('STEEL WIRE ROPE', '8x19S + FC', '10 mm')): n = len(p.prims); p.text(t, 11 if i < 2 else 18, (0, -.6, 22 - i * 22), '-y'); moved(p, n, at(0, 60, 0, 14) @ at(139.4, 0, R + 160, 0, (0, 0, 90)))


def hitch(m):
    from parts import ropes as src
    m.borrow(src, ['plate', 'rod', 'spring', 'nut', 'socket', 'wedge', 'rope', 'clip']); m.camera(az=-58, el=14)


def oils(m):
    m.camera(az=-62, el=14)
    p = m.part('can')
    with Placed(p, -60, 40, 0, 10):
        p.ext(rrect(200, 112, 16, 8), 252, (0, 0, 127), 'z', 'can_red', 5, seg=3); p.ext(rrect(206, 118, 18, 8), 8, (0, 0, 5), 'z', 'can_red', 3); p.ext(rrect(190, 102, 14, 8), 10, (0, 0, 255), 'z', 'can_red', 4)
        p.sweep([(-62, 0, 256), (-62, 0, 286), (-40, 0, 300), (10, 0, 300), (32, 0, 286), (32, 0, 256)], 8, 'plastic_black', 14); p.cyl(22, 34, (70, 0, 274), 'z', 'plastic_black', 3, 40); [p.box((2, 45, 26), (70, 0, 274), 'plastic_black', .4, r=(0, 0, a)) for a in range(0, 180, 20)]
        label(p, 150, 150, (0, -56.4, 120), mat='print_white'); p.box((150, .8, 40), (0, -56.8, 174), 'print_black', .1); p.text('GEAR OIL', 24, (0, -57.6, 174), '-y', 'print_white'); p.text('140', 58, (0, -57.2, 118), '-y', 'print_black'); p.text('4 L', 22, (0, -57.2, 66), '-y', 'print_black')
        p.lathe([(0, 13), (3, 9), (9, -3), (9.6, -8), (7, -14), (0, -16)], (52, -57, 66), 'z', 'paint_yellow', 20, b=0)
    p = m.part('bottle')
    with Placed(p, 124, -46, 0, -14):
        p.ext(rrect(128, 74, 18, 8), 176, (0, 0, 89), 'z', 'can_blue', 7, seg=3); p.lathe([(0, 0), (52, 0), (30, 26), (20, 34), (0, 34)], (0, 0, 172), 'z', 'can_blue', 48, b=3); p.cyl(21, 26, (0, 0, 218), 'z', 'plastic_yellow', 2.5, 40)
        label(p, 96, 96, (0, -37.4, 88), mat='print_white'); p.text('HYDRAULIC OIL', 10.5, (0, -38.2, 116), '-y'); p.text('AW 46', 24, (0, -38.2, 84), '-y', 'can_blue'); p.text('5 L', 14, (0, -38.2, 56), '-y')
    p = m.part('lubricator')  # sits on the rail and feeds it through its felt
    with Placed(p, 30, -140, 0, 24):
        p.box((70, 58, 66), (0, 0, 35), 'clear', 3); p.box((62, 50, 36), (0, 0, 21), 'oil', 2); p.box((74, 62, 9), (0, 0, 70), 'plastic_red', 2); p.cyl(11, 12, (-16, 0, 79), 'z', 'plastic_red', 2, 30); p.box((22, 40, 12), (38, 0, 68), 'nylon', 2); p.box((10, 78, 100), (52, 0, 52), 'galvanized', 1.2); p.cutbox((40, 17, 60), (52, 0, 88))
    p = m.part('pad')  # the machine's ribbed rubber foot
    with Placed(p, -150, -106, 0, 18):
        p.box((120, 120, 26), (0, 0, 13), 'rubber', 3)
        for i in range(4):
            for j in range(4): p.hole(8, 20, (-42 + i * 28, -42 + j * 28, 26), 'z', n=24)
