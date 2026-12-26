"""Induction motor with a quarter cut away: windings, rotor, bearings, fan, terminal box and encoder."""
from parts._common import *

A0, A1 = 272, 538  # what is left of the shell: the corner towards the reader is open


def bearing(p, x, ro=40, ri=20, w=18):
    p.tube(ro, ro - 6, w, (x, 0, 0), 'x', 'steel_bright', .8, 48); p.tube(ri + 6, ri, w, (x, 0, 0), 'x', 'steel_bright', .8, 48); p.tube(ro - 7, ri + 7, w * .3, (x, 0, 0), 'x', 'brass', .3, 40)
    for c in p.ring(9, (ro + ri) / 2, (x, 0, 0), 'x'):
        bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=10, radius=(ro - ri) / 2 - 4.4); bm.transform(Matrix.Translation(V(c))); p._obj(bm, 'steel_bright', 0, sharp=170)


def build():
    m = Model('motor'); m.camera(az=-46, el=19); m.ghost = ['cowl']
    p = m.part('frame', explode=(0, 0, 0))
    p.tube(108, 98, 250, (0, 0, 0), 'x', 'paint_body', 1, 96, A0, A1)
    for i in range(44):
        a = A0 + 5 + (A1 - A0 - 10) * i / 43; y, z = sin(rad(a)), -cos(rad(a))
        if z > .72 and abs(y) < .55: continue
        p.box((236, 15, 3), (0, y * 113, z * 113), 'paint_body', .7, r=(a - 90, 0, 0))
    for x in (-82, 82):
        for s in (-1, 1): p.box((44, 46, 12), (x, s * 84, -126), 'paint_body', 1.4); p.hole(6, 40, (x, s * 94, -126)); p.box((40, 14, 52), (x, s * 70, -104), 'paint_body', 1.4)
    p.mark((60, 100, 40))
    p = m.part('stator', explode=(0, 0, 0))
    p.tube(97.5, 66, 150, (0, 0, 0), 'x', 'steel_dark', .5, 96, A0 + 3, A1 - 3); p.small = True
    for i in range(24): p.tube(97.8, 65.8, .5, (-72 + i * 6.26, 0, 0), 'x', 'print_black', 0, 60, A0 + 2.7, A1 - 2.7)
    p.small = False; p.mark((0, -8, 82))
    p = m.part('winding', explode=(0, 0, 0))
    for s in (-1, 1):
        for i in range(30):
            a = A0 + 8 + i * (A1 - A0 - 40) / 29
            pt = lambda r_, d, x: (s * x, r_ * sin(rad(a + d)), -r_ * cos(rad(a + d)))
            p.sweep([pt(76, 0, 70), pt(78, 1, 92), pt(84, 9, 110), pt(88, 22, 112), pt(84, 30, 92), pt(82, 31, 70)], 3.6, 'copper', 8, res=3)
        p.tube(93, 88, 5, (s * 99, 0, 0), 'x', 'paper', .5, 70, A0 + 10, A1 - 10)
    p.mark((104, -20, 84))
    p = m.part('thermistor', explode=(30, 0, 44)); p.cyl(3.4, 9, (110, -34, 74), 'x', 'plastic_blue', 1, 18); p.sweep([(114, -34, 74), (122, -30, 84), (118, -14, 100), (70, 0, 118)], 1, 'wire_white', 8); p.sweep([(114, -31, 74), (124, -26, 84), (120, -10, 100), (72, 4, 118)], 1, 'wire_red', 8); p.mark((112, -36, 76))
    p = m.part('rotor', explode=(150, 0, 0))
    p.cyl(63.5, 150, (0, 0, 0), 'x', 'steel_dark', .6, 80)
    for s in (-1, 1): p.tube(61, 34, 13, (s * 81, 0, 0), 'x', 'aluminium', 1.4, 64); [p.box((13, 5, 12), (s * 92, 48 * sin(rad(k * 40)), -48 * cos(rad(k * 40))), 'aluminium', .8, r=(k * 40, 0, 0)) for k in range(9)]
    p.small = True
    for i in range(30): a = i * 12; p.box((151, 1.6, .9), (0, 63.4 * sin(rad(a)), -63.4 * cos(rad(a))), 'aluminium', 0, r=(a, 0, 5))
    p.small = False; p.mark((30, -30, 56))
    p = m.part('shaft', explode=(150, 0, 0)); p.cyl(24, 230, (0, 0, 0), 'x', 'steel_bright', .8, 48); p.cyl(19.6, 360, (18, 0, 0), 'x', 'steel_bright', 1.2, 48); p.box((48, 6, 7), (172, 0, 18.6), 'steel', .6); p.mark((180, -14, 14))
    for k, x, e in (('bearing_a', 126, 92), ('bearing_b', -126, -46)):
        p = m.part(k, explode=(e, 0, 0)); bearing(p, x); p.mark((x + 9, -22, 24))
    for k, s, e in (('shield_a', 1, 220), ('shield_b', -1, -84)):
        p = m.part(k, explode=(e, 0, 0))
        pr = [(41, 114), (52, 114), (60, 126), (106, 126), (108, 128), (108, 136), (100, 140), (62, 142), (48, 146), (26, 146), (26, 138), (41, 138)] if s > 0 else [(41, -114), (41, -138), (26, -138), (26, -146), (48, -146), (62, -142), (100, -140), (108, -136), (108, -128), (106, -126), (60, -126), (52, -114)]
        p.lathe(pr, (0, 0, 0), 'x', 'paint_body', 96, *((0, 360) if s < 0 else (0, 360)), b=1.4)
        if s > 0: p.tube(140, 90, 12, (136, 0, 0), 'x', 'paint_body', 1.4, 96); [p.hole(6.5, 40, c, 'x') for c in p.ring(4, 124, (136, 0, 0), 'x', 45)]
        for c in p.ring(6, 96, (s * 140, 0, 0), 'x', 15): p.bolt(6, c, 'x', s, 'cap', washer=False)
        p.mark((s * 141, -58, 56))
    p = m.part('fan', explode=(-128, 0, 0)); p.cyl(28, 22, (-164, 0, 0), 'x', 'plastic_black', 1.4, 40); p.cyl(72, 3, (-154, 0, 0), 'x', 'plastic_black', .6, 64)
    for i in range(9): a = i * 40; p.box((24, 3, 50), (-168, 52 * sin(rad(a)), -52 * cos(rad(a))), 'plastic_black', .6, r=(a, 0, 0))
    p.mark((-180, -40, 36))
    p = m.part('cowl', explode=(-210, 0, 0))
    p.lathe([(106, -142), (109, -142), (109, -190), (100, -200), (34, -200), (34, -197), (99, -197), (106, -189)], (0, 0, 0), 'x', 'paint_dark', 96, b=.8)
    for i in range(3): p.tube(96 - i * 20, 88 - i * 20, 3.4, (-199, 0, 0), 'x', 'steel_dark', .4, 72)
    for i in range(8): p.box((3.4, 3, 64), (-199, 65 * sin(rad(i * 45)), -65 * cos(rad(i * 45))), 'steel_dark', .3, r=(i * 45, 0, 0))
    p.mark((-170, -80, 74))
    p = m.part('box', explode=(0, 0, 40)); p.box((104, 92, 42), (0, 6, 132), 'paint_body', 3); p.cutbox((94, 82, 40), (0, 6, 140)); p.cyl(11, 22, (44, -46, 130), 'y', 'plastic_black', 1.4, 24); p.cyl(14, 7, (44, -52, 130), 'y', 'plastic_black', 1, 6); p.sweep([(44, -56, 130), (44, -84, 124), (50, -110, 90), (52, -120, 20)], 6.4, 'wire_black', 14); p.mark((52, -20, 134))
    p = m.part('links', explode=(0, 0, 84)); p.box((78, 46, 7), (-4, 10, 122), 'plastic_black', 1)
    for i in range(3):
        for j in (-1, 1): p.cyl(3, 17, (-28 + i * 24, 10 + j * 13, 132), 'z', 'brass', .3, 16); p.nut(5.4, (-28 + i * 24, 10 + j * 13, 133), 'z', 'brass')
        p.box((8, 36, 1.6), (-28 + i * 24, 10, 129), 'copper_plain', .3)
        for j, t in ((-1, ('U1', 'V1', 'W1')), (1, ('W2', 'U2', 'V2'))): p.text(t[i], 4.6, (-17 + i * 24, 10 + j * 13, 125.8), 'z', 'print_white')
    p.mark((-4, -3, 140))
    p = m.part('lid', explode=(0, 0, 150)); p.box((106, 94, 5), (0, 6, 155.5), 'paint_body', 1.6); [p.bolt(5, (sx * 45, 6 + sy * 39, 158), 'z', 1, 'pan') for sx in (-1, 1) for sy in (-1, 1)]; p.mark((20, -20, 158))
    p = m.part('encoder', explode=(-268, 0, 0)); p.cyl(29, 34, (-222, 0, 0), 'x', 'aluminium', 2, 48); p.cyl(29.4, 10, (-236, 0, 0), 'x', 'plastic_black', 2, 48); p.cyl(6, 16, (-203, 0, 0), 'x', 'steel_bright', .6, 24); p.sweep([(-224, -28, 0), (-224, -46, -4), (-222, -60, -34), (-214, -66, -110)], 3, 'wire_grey', 10); p.mark((-226, -24, 18))
    turn = [(0, (0, 0, 0), ((1, 0, 0), 0)), (.6, (0, 0, 0), ((1, 0, 0), 0)), (5.4, (0, 0, 0), ((1, 0, 0), 1800)), (6, (0, 0, 0), ((1, 0, 0), 1800))]
    m.clip('work', 6, {'rotor': turn, 'shaft': turn, 'fan': turn, 'winding': glow((0, 0), (.5, .7), (5.2, 0), (6, 0)), 'encoder': glow((0, 0), (1.6, .6), (5.2, 0), (6, 0))})
    # one phase lost: it hums and heats, it does not turn
    hum = [(0, *STILL)] + [(.6 + i * .1, (0, 0, 0), ((1, 0, 0), 2.4 if i % 2 else -2.4)) for i in range(44)] + [(5.1, *STILL), (6, *STILL)]
    m.clip('fault', 6, {'rotor': hum, 'shaft': hum, 'fan': hum, 'winding': glow((0, 0), (.5, .6), (2, .8), (3.2, 1), (5, .3), (6, .3)), 'thermistor': glow((0, 0), (3.6, 1), (6, 1))})
    return m
