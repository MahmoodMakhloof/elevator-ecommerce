"""Cabin and calls: the plates people touch, and what the cabin carries."""
from shelves._common import *


def cop(m): from parts import call_box as c; m.borrow(c, None)


def button(p, x, z, y=0, r=16, ring='led_blue', face='stainless', mark=None, mat='print_black'):
    """A round push button seated in a plate whose face is at `y`."""
    p.tube(r, r * .82, 5, (x, y - 1.6, z), 'y', ring, .8, 56); p.cyl(r * .79, 6.4, (x, y - 1.8, z), 'y', face, 1.4, 56)
    if mark == 'up' or mark == 'down': s = 1 if mark == 'up' else -1; p.ext([(x - r * .36, z - s * r * .22), (x + r * .36, z - s * r * .22), (x, z + s * r * .38)], .5, (0, y - 5.2, 0), 'y', mat, 0)
    elif mark: p.text(mark, r * .8, (x, y - 5.2, z), '-y', mat)


def hall(m):
    """Two landing call plates: brushed steel, and black acrylic."""
    m.camera(az=-62, el=12)
    p = m.part('steel')
    with Placed(p, -64, 40, 168, 12):
        p.box((96, 34, 320), (0, 22, 0), 'galvanized', 1.4); p.ext(rrect(116, 336, 9), 3.4, (0, 3, 0), 'y', 'stainless', 1.1); p.box((78, 3, 74), (0, .4, 96), 'black_gloss', 1.4)
        p.text('3', 52, (12, -1.6, 96), '-y', 'led_red', .1); p.ext([(-30, 84), (-12, 84), (-21, 110)], .5, (0, -1.6, 0), 'y', 'led_red', .1)
        button(p, 0, 8, 1.2, 19, 'led_blue', mark='up'); button(p, 0, -46, 1.2, 19, 'plastic_white', mark='down')
        p.cyl(9, 5, (0, 1, -112), 'y', 'steel', .8, 40); p.cyl(5.4, 2, (0, -2, -112), 'y', 'brass', .3, 28); p.box((1.4, .8, 7), (0, -3.2, -112), 'print_black', 0)
        [p.bolt(4.4, (x, 1.2, z), 'y', -1, 'cap', washer=False, mat='steel') for x in (-50, 50) for z in (-160, 160)]
    p = m.part('acrylic')
    with Placed(p, 72, -48, 146, -8):
        p.box((92, 20, 276), (0, 15, 0), 'plastic_black', 2); p.ext(rrect(108, 292, 12, 8), 7, (0, 2, 0), 'y', 'black_gloss', 1.6); p.ext(rrect(100, 284, 10, 8), .4, (0, -1.7, 0), 'y', 'black_gloss', 0)
        p.text('5', 62, (10, -2.2, 78), '-y', 'led_blue', .1); p.ext([(-36, 88), (-18, 88), (-27, 66)], .4, (0, -2.1, 0), 'y', 'led_blue', 0)
        for z, k, c in ((-14, 'up', 'led_blue'), (-70, 'down', 'print_white')): p.tube(21, 18.6, 1, (0, -1.9, z), 'y', c, .2, 56); s = 1 if k == 'up' else -1; p.ext([(-8, z - s * 5), (8, z - s * 5), (0, z + s * 9)], .6, (0, -2.1, 0), 'y', c, 0)
        label(p, 40, 2, (0, -2.2, -118), mat='aluminium')


def buttons(m):
    """Loose buttons in silver and gold with their lights, and a floor indicator."""
    m.camera(az=-60, el=22)
    def loose(p, ring, face, mark, r=19):
        p.cyl(r * 1.04, 5, (0, 3, 0), 'y', face, 1.4, 64); button(p, 0, 0, 1, r * .94, ring, face, mark)
        p.cyl(r * .78, 26, (0, 18, 0), 'y', 'plastic_black', 1, 44); p.tube(r * 1.02, r * .8, 7, (0, 12, 0), 'y', 'plastic_dark', .8, 6); p.box((r * 1.1, 12, r * .8), (0, 36, 0), 'plastic_white', 1)
        for i, c in enumerate(('wire_red', 'wire_black', 'wire_yellow', 'wire_blue')): x = (i - 1.5) * r * .24; p.sweep([(x, 42, 0), (x, 54, -1), (x * 1.6, 68, -r * .5), (x * 2.2, 88, -r * .86)], 1.15, c, 8)
    for k, (x, y, t, tilt, ring, face, mark) in enumerate(((-66, -36, 16, -24, 'led_blue', 'gold', '2'), (0, -66, -2, -24, 'led_red', 'stainless', '1'), (64, -50, -18, -24, 'led_blue', 'stainless', 'up'))):
        p = m.part(f'button{k}')
        with Placed(p, x, y, 21, t): 
            n = len(p.prims); loose(p, ring, face, mark, 22); moved(p, n, rot((tilt, 0, 0)))
    p = m.part('indicator')
    with Placed(p, 0, 46, 62, 4):
        p.box((176, 26, 112), (0, 12, 0), 'plastic_black', 2.4); p.ext(rrect(188, 124, 8), 4, (0, -2, 0), 'y', 'stainless', 1.2); p.box((160, 3, 96), (0, -3.6, 0), 'black_gloss', 1); p.small = True
        on = {'7': ('11111', '00001', '00010', '00100', '01000', '01000', '01000'), 'u': ('00100', '01110', '11111', '00100', '00100', '00100', '00100')}
        for ch, x0 in (('u', -62), ('7', 14)):
            for r_, row in enumerate(on[ch]):
                for c_, v in enumerate(row): p.cyl(4.6, 1.2, (x0 + c_ * 11.6, -5.6, 35 - r_ * 11.6), 'y', 'led_red' if v == '1' else 'led_off', .2, 20)
        p.small = False


def access(m):
    """A keypad reader with its cards and tags."""
    m.camera(az=-60, el=20)
    p = m.part('reader')
    with Placed(p, -30, 44, 92, 10):
        p.box((112, 20, 178), (0, 10, 0), 'plastic_dark', 5); p.ext(rrect(116, 182, 12, 8), 7, (0, -2, 0), 'y', 'black_gloss', 2); p.box((70, .8, 3), (0, -6, 76), 'led_blue', 0)
        for i, ch in enumerate(('1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#')): x, z = -30 + (i % 3) * 30, 46 - (i // 3) * 26; p.tube(11, 10, .8, (x, -5.9, z), 'y', 'print_white', 0, 44); p.text(ch, 11, (x, -5.9, z - (2.5 if ch == '*' else 0)), '-y', 'print_white')
        for k, r_ in enumerate((7, 12, 17)): p.sweep([(r_ * cos(rad(a)), -6, -70 + r_ * sin(rad(a))) for a in range(40, 141, 10)], .9, 'led_blue', 6, straight=True)
        p.cyl(2, .8, (0, -6, -69), 'y', 'led_blue', 0, 16)
    p = m.part('cards')
    with Placed(p, 34, -62, 1, -20):
        p.ext(rrect(86, 54, 4), 1.2, (0, 0, .6), 'z', 'white_gloss', .3); p.box((86.4, 14, 1.3), (0, 12, .62), 'plastic_blue', 0); p.text('ACCESS CARD', 7, (0, -10, 1.3), 'z')
        p.ext(rrect(86, 54, 4), 1.2, (8, 6, 1.9), 'z', 'white_gloss', .3, r=(0, 0, 16)); n = len(p.prims); p.box((86.2, 14, .5), (0, 12, 0), 'plastic_blue', 0); p.text('ACCESS CARD', 8, (0, -8, .4), 'z'); moved(p, n, Matrix.Translation((8, 6, 2.6)) @ rot((0, 0, 16)))
    p = m.part('tags')
    for x, y, t, c in ((-62, -74, 30, 'can_blue'), (-24, -104, -40, 'can_red')):
        with Placed(p, x, y, 4, t):
            p.ext(arc(0, 0, 17, -50, 230, 34) + [(-7, -30), (-4, -35), (4, -35), (7, -30)], 7, (0, 0, 0), 'z', c, 2.4, seg=3); p.cyl(9.6, 1.4, (0, 0, 3.4), 'z', 'plastic_black', .4, 40)
            p.sweep([(10 * cos(2 * pi * i / 24), -43 + 11 * sin(2 * pi * i / 24), .6 + .6 * sin(2 * pi * i / 24)) for i in range(24)], 1.1, 'steel_bright', 8, closed=True, straight=True)


def accessories(m):
    """The cabin's fan, its stop button, its gong and a load sensor."""
    m.camera(az=-60, el=17)
    p = m.part('fan')
    with Placed(p, -40, 40, 104, 10):
        p.box((200, 62, 200), (0, 16, 0), 'plastic_dark', 1.4); p.hole(91, 200, (0, 16, 0), 'y', n=96); p.tube(93, 89, 60, (0, 16, 0), 'y', 'plastic_black', 1, 96)
        for i in range(7):
            n = len(p.prims); p.ext([(26, -9), (80, -26), (87, -4), (84, 22), (52, 26), (26, 10)], 3, (0, 0, 0), 'y', 'plastic_light', 1); moved(p, n, Matrix.Translation((0, 6, 0)) @ Matrix.Rotation(rad(i * 360 / 7), 4, 'Y') @ Matrix.Rotation(rad(20), 4, 'X'))
        p.cyl(31, 34, (0, 8, 0), 'y', 'plastic_light', 4, 56); p.cyl(20, 1, (0, -9.4, 0), 'y', 'aluminium', .3, 48); p.box((196, 3, 196), (0, 46, 0), 'plastic_dark', 1)
        for r_ in (88, 72, 56, 40): p.sweep([(r_ * cos(2 * pi * i / 72), -18, r_ * sin(2 * pi * i / 72)) for i in range(72)], 1.7, 'steel_bright', 8, closed=True, straight=True)
        [p.sweep([(30 * cos(rad(a)), -19, 30 * sin(rad(a))), (106 * cos(rad(a)), -17, 106 * sin(rad(a)))], 2, 'steel_bright', 8, straight=True) for a in (45, 135, 225, 315)]
        [p.bolt(7, (x, -15, z), 'y', -1, 'pan', washer=False) for x in (-88, 88) for z in (-88, 88)]
    p = m.part('stop')
    with Placed(p, 118, -44, 46, -8):
        p.box((78, 62, 90), (0, 0, 0), 'plastic_yellow', 6); p.box((79, 1.2, 91), (0, -8, 0), 'plastic_black', 1); p.cyl(27, 10, (0, -35, 4), 'y', 'plastic_yellow', 1, 56); p.cyl(12, 26, (0, -46, 4), 'y', 'plastic_red', 1, 36); p.lathe([(0, -11), (24, -11), (26, -6), (25, 4), (20, 10), (0, 12)], (0, -62, 4), 'y', 'plastic_red', 64, b=2, r=(180, 0, 0)); p.text('STOP', 9, (0, -32, -36), '-y')
    p = m.part('gong')
    with Placed(p, -58, -96, 30, 14): p.cyl(52, 15, (0, 0, -21), 'z', 'plastic_grey', 3, 72); p.lathe([(0, 22), (20, 20), (40, 10), (48, -6), (49, -14), (0, -14)], (0, 0, 0), 'z', 'steel_bright', 80, b=1); p.cyl(6, 6, (0, 0, 23), 'z', 'zinc', 1, 6)
    p = m.part('sensor')
    with Placed(p, 58, -126, 13, -20): p.box((112, 32, 25), (0, 0, 0), 'stainless', 2.4); p.hole(9, 90, (0, 0, 0), 'y', n=40); p.hole(6, 90, (-42, 0, 0), 'z', n=28); p.hole(6, 90, (42, 0, 0), 'z', n=28); p.sweep([(56, 0, 0), (78, 2, -2), (104, 16, -9), (118, 44, -9)], 3.4, 'wire_black', 12)


def cabin(m):
    """The place itself: a cabin with its front and one side taken away."""
    m.camera(az=-52, el=19, fill=.35, pad=1.06); W, D, H = 1300, 1250, 2200
    p = m.part('floor'); p.box((W + 60, D + 60, 90), (0, 0, -46), 'paint_dark', 6); p.box((W, D, 10), (0, 0, 3), 'marble', 1); p.small = True; [p.box((W - 2, 3, 1), (0, y, 8.2), 'concrete', 0) for y in (-300, 0, 300)]; [p.box((3, D - 2, 1), (x, 0, 8.2), 'concrete', 0) for x in (-325, 0, 325)]; p.small = False
    p = m.part('walls'); y0 = D / 2
    for i in range(4): p.box((W / 4 - 6, 26, H), (-W / 2 + W / 4 * (i + .5), y0 + 13, H / 2 + 8), 'stainless' if i in (0, 3) else 'walnut', 1.6)
    p.box((W / 2 - 24, 6, 900), (0, y0 - 5, 1420), 'mirror', 1.4)
    for i in range(3): p.box((26, D / 3 - 6, H), (-W / 2 - 13, -D / 2 + D / 3 * (i + .5), H / 2 + 8), 'stainless' if i != 1 else 'walnut', 1.6)
    p.box((W, 14, 100), (0, y0 - 6, 58), 'aluminium', 1.4); p.box((14, D, 100), (-W / 2 + 6, 0, 58), 'aluminium', 1.4)
    p = m.part('rail'); p.cyl(19, W - 260, (0, y0 - 62, 920), 'x', 'steel_bright', 4, 36); [p.cyl(11, 62, (x, y0 - 32, 920), 'y', 'steel_bright', 1, 28) for x in (-430, 430)]
    p = m.part('roof'); p.box((W + 40, D + 40, 60), (-6, 6, H + 44), 'paint_white', 5); p.box((W - 170, D - 170, 14), (0, 0, H + 8), 'light', 3)
    p.box((60, 60, 90), (300, 100, H + 118), 'plastic_yellow', 6); p.box((W, 60, 80), (0, -60, H + 114), 'galvanized', 3)
    p = m.part('cop')
    with Placed(p, -W / 2 + 12, -D / 2 + 260, 1160, 90):
        p.box((250, 12, 1180), (0, 0, 0), 'steel_bright', 3); p.box((170, 5, 150), (0, -8, 380), 'black_gloss', 2); p.text('3', 120, (20, -11, 380), '-y', 'led_red', .2); p.ext([(-62, 356), (-26, 356), (-44, 402)], 1, (0, -11, 0), 'y', 'led_red', 0)
        for i in range(8): button(p, -48 + (i % 2) * 96, 190 - (i // 2) * 100, -6, 34, 'led_blue' if i == 2 else 'plastic_white', mark=str(8 - i if i % 2 else 7 - i + 0))
        button(p, -48, -250, -6, 30, 'plastic_yellow', 'plastic_yellow'); button(p, 48, -250, -6, 30, 'plastic_white')
        p.small = True; [p.cyl(4, 2, (-40 + a * 16, -6.6, -360 - b * 16), 'y', 'print_black', 0, 14) for a in range(6) for b in range(4)]; p.small = False
    p = m.part('sill'); p.box((W, 90, 14), (0, -D / 2 - 40, 0), 'aluminium', 2)
