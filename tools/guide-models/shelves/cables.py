"""Cables and installation."""
from shelves._common import *


def flat(m):
    """A roll of flat travelling cable, its end split into numbered cores."""
    m.camera(az=-46, el=22); n = 5; pitch = 13.4; r_ = 6.2; w = n * pitch
    p = m.part('roll'); R0 = 82; step = 13.6; turns = 5.2; N = int(turns * 46); mats = 'wire_black'
    def pt(t): a = 2 * pi * turns * t - pi / 2; R = R0 + step * turns * t; return (R * cos(a), R * sin(a))
    H = R0 + step * turns + 7; P = [pt(i / N) for i in range(N + 1)]; e = P[-1]
    # the last turn comes off along the floor towards the reader
    tail = [(P[-1][0], P[-1][1])]; P = P[:-6]; a_, b_ = P[-1], P[-2]
    run = [(a_[0] + 16 * i, max(-H + 7, a_[1] - 6 * i + i * i * .2)) for i in range(1, 14)]
    for k in range(n):
        y = (k - (n - 1) / 2) * pitch; p.sweep([(u, y, H + v) for u, v in P + run], r_, mats, 10, res=2)
    for s in range(n - 1): y = (s - (n - 2) / 2) * pitch; p.sweep([(u, y, H + v) for u, v in P + run], 3.4, mats, 6, res=1)
    end = V((run[-1][0], 0, H + run[-1][1])); cols = ('wire_blue', 'wire_brown', 'wire_black', 'wire_white', 'wire_red', 'wire_yellow', 'wire_green', 'wire_grey', 'wire_red', 'wire_white')
    q = m.part('cores'); rnd = random.Random(4)
    for k in range(n):
        y = (k - (n - 1) / 2) * pitch; o = V((end.x - 2, y, end.z))
        for j in range(4): a = 2 * pi * j / 4 + .4; s = o + V((0, 2.6 * cos(a), 2.6 * sin(a))); f = V((end.x + 74 + rnd.uniform(-9, 9), y * 1.9 + (j - 1.5) * 5.4, max(3.6, 5 + rnd.uniform(0, 26)))); q.sweep([s, s + V((18, 0, 0)), s.lerp(f, .6) + V((0, 0, 3)), f], 1.9, cols[(k * 4 + j) % len(cols)], 8); d = V((1, (f.y - y) * .012, 0)).normalized(); q.sweep([f, f + d * 9], 1.15, 'copper', 6, straight=True)
    t = m.part('ties')
    for a in (40, 160, 280):
        c, s = cos(rad(a)), sin(rad(a)); t.box((step * turns + 24, w + 8, 5), ((R0 + step * turns / 2) * c, 0, H + (R0 + step * turns / 2) * s), 'plastic_white', 1.4, r=(0, -a, 0))


def coil(p, R, r_, mat, seed, turns=46, cr=17):
    """A shop roll of single-core wire, lying flat at the origin."""
    rnd = random.Random(seed)
    for i in range(turns):
        a = 2.399963 * i; q = cr * (i / turns) ** .5; dr, dz = q * cos(a), q * sin(a) * 1.15; k, f = rnd.uniform(-1.3, 1.3), rnd.uniform(0, 6)
        p.sweep([((R + dr + k * sin(3 * t + f)) * cos(t), (R + dr + k * sin(3 * t + f)) * sin(t), cr * 1.2 + dz + k * cos(2 * t + f)) for t in (2 * pi * j / 56 for j in range(56))], r_, mat, 7, closed=True, straight=True)
    for a in (20, 140, 260):
        with Placed(p, R * cos(rad(a)), R * sin(rad(a)), cr * 1.2, a): p.tube(cr + 5.4, cr + 3.8, 13, (0, 0, 0), 'y', 'clear' if False else 'plastic_white', .3, 30)


def rolls(m):
    m.camera(az=-56, el=27)
    for i, (x, y, z, t, c) in enumerate(((0, 40, 0, 0, 'wire_blue'), (3, 42, 45, 40, 'wire_yellow'), (-2, 38, 90, 80, 'wire_red'))):
        p = m.part(f'roll{i}')
        with Placed(p, x, y, z, t): coil(p, 86, 3, c, i + 1)
    p = m.part('front')
    with Placed(p, 34, -92, 88, 20, tilt=(62, 0, 0)): n = len(p.prims); coil(p, 78, 3, 'wire_black', 9); moved(p, n, Matrix.Translation((0, 0, 0)))
    p = m.part('ends'); p.sweep([(-86, 20, 118), (-108, -6, 96), (-122, -40, 40), (-128, -84, 8), (-104, -126, 3.4), (-62, -140, 3.4)], 3, 'wire_red', 10); p.sweep([(-62, -140, 3.4), (-50, -142, 3.4)], 1.8, 'copper', 8, straight=True)


def terminals(m):
    """Rail terminals with wires in them, before a length of slotted trunking."""
    m.camera(az=-58, el=20)
    p = m.part('trunk'); W, D, H = 300, 52, 74
    with Placed(p, 0, 74, 0, 0):
        p.box((W, 3, H), (0, D / 2, H / 2), 'plastic_grey', .4); p.box((W, D, 3), (0, 0, 1.5), 'plastic_grey', .4) if False else None
        [p.box((W, D, 3), (0, 0, z), 'plastic_grey', .5) for z in (1.6, H - 1.6)]
        k = 24; [p.box((W / k * .62, 3, H - 22), (-W / 2 + W / k * (i + .5), -D / 2 + 1, H / 2), 'plastic_grey', .5) for i in range(k)]; [p.box((W, 3, 12), (0, -D / 2 + 1, z), 'plastic_grey', .5) for z in (6, H - 6)]
        p.box((W * .62, D + 5, 3), (-W * .19, -4, H + 8), 'plastic_grey', .8, r=(-9, 0, 0))
        for i, c in enumerate(('wire_red', 'wire_blue', 'wire_yellow', 'wire_black')): p.sweep([(-150, -6 + i * 5, 20 + i * 9), (150, -6 + i * 5, 20 + i * 9), (176, -8 + i * 5, 22 + i * 9), (196, -16 + i * 5, 14 + i * 8)], 2.6, c, 8)
    p = m.part('din'); rail(p, 232, (0, 6, 34))
    p = m.part('blocks'); prof = [(5, 8), (5, 58), (-22, 66), (-34, 56), (-40, 50), (-40, 18), (-34, 12), (-22, 2)]
    cols = ['plastic_grey'] * 5 + ['plastic_blue'] * 3 + ['plastic_grey'] * 2 + ['plastic_green']
    for i, c in enumerate(cols):
        x = -96 + i * 12.6; p.ext(prof[::-1], 11.8, (x, 0, 0), 'x', c, .6); p.box((6, .8, 12), (x, -40.2, 34), 'print_white', 0); p.text(str(i + 1), 6, (x, -40.8, 34), '-y') if c != 'plastic_green' else p.box((6, 1, 12), (x, -40.4, 34), 'plastic_yellow', 0)
        for s in (-1, 1): z = 34 + s * 19.5; p.cyl(4.4, 2, (x, -36.4, z), 'y', 'print_black', 0, 24, r=(s * 38, 0, 0)); p.cyl(3.6, 2.4, (x, -37, z), 'y', 'zinc', .4, 22, r=(s * 38, 0, 0))
    p.box((8, 48, 62), (-96 + 11 * 12.6 - 1, -16, 34), 'plastic_dark', 1); p.box((8, 48, 62), (-106, -16, 34), 'plastic_dark', 1)
    p = m.part('wires')
    for i, c in ((0, 'wire_red'), (1, 'wire_black'), (2, 'wire_yellow'), (5, 'wire_blue'), (6, 'wire_blue'), (8, 'wire_brown'), (10, 'wire_green')):
        x = -96 + i * 12.6; p.sweep([(x, -34, 12), (x, -46, 4), (x, -64, 3), (x + 4 + i, -112 - (i % 3) * 14, 3)], 2.4, c, 8)
    p = m.part('single')  # one block and a strip on their own
    with Placed(p, 112, -78, 0, -24): p.box((112, 22, 17), (0, 0, 9), 'nylon', 1.4); [(p.cyl(3.4, 2, (-48 + i * 10.6, 0, 18), 'z', 'zinc', .4, 20), p.cyl(2.6, 1, (-48 + i * 10.6, -11, 8), 'y', 'print_black', 0, 18)) for i in range(10)]


def fixings(m):
    """Beam ends, expansion anchors and machine bolts."""
    m.camera(az=-54, el=22)
    p = m.part('beam'); h, b, t, f = 190, 150, 9, 13
    H_ = [(-b / 2, 0), (b / 2, 0), (b / 2, f), (t / 2 + 8, f), (t / 2, f + 8), (t / 2, h - f - 8), (t / 2 + 8, h - f), (b / 2, h - f), (b / 2, h), (-b / 2, h), (-b / 2, h - f), (-t / 2 - 8, h - f), (-t / 2, h - f - 8), (-t / 2, f + 8), (-t / 2 - 8, f), (-b / 2, f)]
    with Placed(p, -76, 90, 0, 24): p.ext(H_, 330, (0, 0, 0), 'y', 'paint_dark', .8); p.ext(H_, 1.2, (0, -165.4, 0), 'y', 'steel', 0)
    p = m.part('channel'); U = [(0, 0), (62, 0), (62, 9), (9, 13), (9, 107), (62, 111), (62, 120), (0, 120)]
    with Placed(p, 74, 74, 0, 24): p.ext(U, 270, (0, 0, 0), 'y', 'oxide', .8); p.ext(U, 1.2, (0, -135.4, 0), 'y', 'steel', 0)
    def anchor(p):
        """Expansion anchor along x: cone, sleeve, washer, nut and thread."""
        p.cyl(9, 96, (0, 0, 0), 'x', 'zinc', .8, 28); p.cyl(9, 26, (-60, 0, 0), 'x', 'zinc', .6, 32, r2=13.4); p.tube(12.6, 9.4, 44, (-26, 0, 0), 'x', 'zinc', .8, 40); p.cyl(21, 3.4, (16, 0, 0), 'x', 'zinc', .5, 40); p.nut(15.4, (26, 0, 0), 'x', h=14); p.small = True; [p.tube(9.5, 8.4, 1.5, (38 + i * 3, 0, 0), 'x', 'steel_dark', .2, 28) for i in range(8)]; p.small = False
        [p.box((34, 1, 1.4), (-30, 12.4 * cos(a), 12.4 * sin(a)), 'print_black', 0) for a in (0, 2.09, 4.19)]
    p = m.part('anchors')
    for x, y, t in ((-66, -128, 16), (22, -152, -8)):
        with Placed(p, x, y, 17, t): anchor(p)
    p = m.part('bolts')
    for x, y, t in ((130, -98, 30), (164, -134, -34)):
        with Placed(p, x, y, 15, t): p.bolt(17, (0, 0, 0), 'x', 1, l=78, washer=False); p.small = True; [p.tube(9, 7.6, 1.5, (-74 + i * 3, 0, 0), 'x', 'steel_dark', .2, 28) for i in range(12)]; p.small = False
    p = m.part('nuts'); p.nut(17, (92, -160, 8), 'z', h=14); p.cyl(8.4, 14.4, (92, -160, 8), 'z', 'print_black', 0, 28); p.tube(19, 9, 3.4, (62, -186, 1.8), 'z', 'zinc', .5, 40); p.tube(19, 9, 3.4, (128, -176, 1.8), 'z', 'zinc', .5, 40)


def place(m):
    """Cable drum, trunking and fixings: what an installation starts with."""
    m.camera(az=-48, el=19); R = 250
    p = m.part('drum')
    with Placed(p, -20, 60, 0, 16):
        for s in (-1, 1): p.tube(R, 34, 22, (s * 128, 0, R), 'x', 'wood', 1.6, 80); [p.bolt(13, (s * 139, 92 * cos(rad(a)), R + 92 * sin(rad(a))), 'x', s) for a in range(45, 360, 90)]; p.small = True; [p.box((1, .8, 2 * (R * R - (a * 62 - 217) ** 2) ** .5 - 20), (s * 139.2, a * 62 - 217, R), 'wood_dark', 0) for a in range(8)]; p.small = False
        p.cyl(96, 240, (0, 0, R), 'x', 'wood_dark', 1, 48); d = 23
        for r_, k, off in ((168, 10, 0), (188, 9, .5), (208, 6, 0)):
            for i in range(k): x = -104 + (i + off) * d; p.sweep([(x, r_ * cos(2 * pi * j / 80), R + r_ * sin(2 * pi * j / 80)) for j in range(80)], d / 2 - .2, 'wire_black', 12, closed=True, straight=True)
        x = -104 + 6 * d; p.sweep([(x, 208 * cos(rad(a)), R + 208 * sin(rad(a))) for a in range(150, 258, 8)] + [(x + 6, -80, 36), (x + 20, -150, 14), (x + 40, -220, 12)], d / 2 - .2, 'wire_black', 14, res=3)
        o = V((x + 40, -220, 12)); dr = V((.27, -1, 0)).normalized(); sd = V((1, .27, 0)).normalized()
        for i, c in enumerate(('wire_brown', 'wire_blue', 'wire_grey', 'wire_green')): s = o + sd * (i - 1.5) * 4.4; e = o + dr * 62 + sd * (i - 1.5) * 17 + V((0, 0, -5 + (i % 2) * 8)); p.sweep([s, s + dr * 18, e], 4.2, c, 10); p.sweep([e, e + dr * 15 + sd * (i - 1.5) * 2], 2.6, 'copper', 8, straight=True)
    p = m.part('anchors')
    for x, y, t in ((-176, -236, 14), (-112, -290, -6)):
        with Placed(p, x, y, 21, t):
            p.cyl(11, 118, (0, 0, 0), 'x', 'zinc', .8, 28); p.cyl(11, 32, (-73, 0, 0), 'x', 'zinc', .6, 32, r2=16.6); p.tube(15.4, 11.4, 54, (-32, 0, 0), 'x', 'zinc', .8, 40); p.cyl(26, 4, (20, 0, 0), 'x', 'zinc', .5, 40); p.nut(19, (32, 0, 0), 'x', h=17); p.small = True; [p.tube(11.6, 10.2, 1.8, (46 + i * 3.6, 0, 0), 'x', 'steel_dark', .2, 28) for i in range(8)]; p.small = False
