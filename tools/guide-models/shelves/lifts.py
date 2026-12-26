"""Whole lifts."""
from shelves._common import *


def hydraulic(m): from parts import hydraulic as c; m.borrow(c, None)


def complete(m):
    """The guide's own lift, cut open from the machine room to the pit."""
    from parts import elevator
    m.borrow(elevator, None); m.camera(az=-28, el=13, fill=.55, pad=1.09)


def home(m):
    """A home lift: a small glazed car on two posts, passing through the floor above."""
    m.camera(az=-54, el=13, pad=1.05); W, D = 860, 940; H = 3350; F = 2560
    p = m.part('floor'); p.box((1500, 1560, 60), (40, -40, -32), 'walnut', 3); p.small = True; [p.box((1498, 3, 1), (40, -40 + (i - 4.5) * 156, -1.6), 'print_black', 0) for i in range(10)]; p.small = False
    p = m.part('posts')
    for s in (-1, 1): p.box((74, 96, H), (s * 300, D / 2 + 86, H / 2), 'aluminium', 9); p.box((26, 12, H - 30), (s * 300, D / 2 + 35, H / 2), 'print_black', 1); p.box((150, 170, 26), (s * 300, D / 2 + 86, 12), 'paint_white', 5)
    p.box((740, 90, 70), (0, D / 2 + 86, H - 40), 'paint_white', 8)
    p = m.part('slab')  # the opening in the ceiling, with its trim
    X, Y = 1500, 1560; hx, hy = W + 110, D + 330; cy = 80
    for x0, x1, y0, y1 in ((-X / 2, -hx / 2, -Y / 2, Y / 2), (hx / 2, X / 2, -Y / 2, Y / 2), (-hx / 2, hx / 2, -Y / 2, cy - hy / 2 - 0), (-hx / 2, hx / 2, cy + hy / 2, Y / 2)):
        if y1 - y0 > 8 and x1 - x0 > 8: p.box((x1 - x0, y1 - y0, 210), ((x0 + x1) / 2 + 40 * 0, (y0 + y1) / 2 - 40 * 0, F), 'paint_white', 2); p.box((x1 - x0, y1 - y0, 22), ((x0 + x1) / 2, (y0 + y1) / 2, F + 116), 'walnut', 2)
    p = m.part('car'); Z = 34; R = 90
    base = rrect(W, D, R, 10); p.ext(base, 74, (0, 0, Z + 36), 'z', 'paint_white', 10, seg=3); p.ext(rrect(W - 70, D - 70, R - 30, 10), 8, (0, 0, Z + 76), 'z', 'walnut', 1); p.ext(base, 110, (0, 0, Z + 2090), 'z', 'paint_white', 16, seg=3); p.ext(rrect(W - 240, D - 280, 60, 8), 8, (0, 0, Z + 2034), 'z', 'light', 2)
    p.box((W - 150, 26, 1980), (0, D / 2 - 14, Z + 1060), 'paint_white', 6)
    for sx in (-1, 1): [p.cyl(24, 1990, (sx * (W / 2 - 30), sy * (D / 2 - 34), Z + 1060), 'z', 'paint_white', 3, 40) for sy in (-1, 1)]; p.box((22, D - 90, 640), (sx * (W / 2 - 14), 0, Z + 392), 'paint_white', 5); p.box((9, D - 90, 1300), (sx * (W / 2 - 14), 0, Z + 1366), 'glass_lift', 0); p.box((26, D - 70, 34), (sx * (W / 2 - 14), 0, Z + 726), 'aluminium', 4)
    p.box((150, 16, 520), (190, D / 2 - 34, Z + 1180), 'black_gloss', 6); [p.cyl(25, 12, (190, D / 2 - 46, Z + 1060 + i * 108), 'y', c, 2, 40) for i, c in enumerate(('plastic_red', 'plastic_white', 'led_blue'))]; p.cyl(17, 520, (-150, D / 2 - 62, Z + 960), 'x', 'steel_bright', 4, 32); [p.cyl(9, 44, (-150 + s * 200, D / 2 - 42, Z + 960), 'y', 'steel_bright', 1, 20) for s in (-1, 1)]
    q = m.part('door')
    with Placed(q, -W / 2 + 34, -D / 2 - 4, Z + 78, -58):
        w, h = W - 80, 1950; [q.box((52, 34, h), (x, 0, h / 2), 'paint_white', 6) for x in (26, w - 26)]; [q.box((w, 34, 56), (w / 2, 0, z), 'paint_white', 6) for z in (28, 660, h - 28)]; q.box((w - 90, 18, 590), (w / 2, 0, 345), 'paint_white', 3); q.box((w - 90, 8, h - 770), (w / 2, 0, 660 + (h - 700) / 2), 'glass_lift', 0); q.cyl(13, 380, (w - 34, -48, 960), 'z', 'steel_bright', 4, 28); [q.cyl(8, 40, (w - 34, -28, 960 + s * 150), 'y', 'steel_bright', 1, 20) for s in (-1, 1)]
