"""Retiring cam on the car and the landing lock it works: coil on, the cam is held back; coil off, it opens the lock."""
from parts._common import *


def build():
    m = Model('cam'); m.camera(az=-62, el=14)
    L, th0, th1 = 70, -15, 52; px = -66
    p = m.part('plate', explode=(-60, 0, 0)); p.box((8, 70, 430), (-76, 10, 0), 'galvanized', 1.4)
    for z in (70, -130): [p.box((20, 5, 26), (px - 2, 10 + s * 17, z), 'steel', 1) for s in (-1, 1)]
    for z in (-190, 190): p.bolt(11, (-72, 10, z), 'x', 1)
    p.mark((-72, -24, -60))
    p = m.part('coil', explode=(-40, -30, 90)); p.box((54, 58, 84), (-42, 10, 158), 'paint_dark', 2.4); p.box((40, .8, 26), (-42, -19.4, 164), 'aluminium', .1); p.text('110V DC', 7, (-42, -20.2, 164), '-y')
    p.sweep([(-42, 10, 200), (-42, 10, 216), (-52, 10, 232), (-74, 12, 236), (-92, 14, 220)], 3.4, 'wire_black', 10); p.mark((-24, -19, 186))
    p = m.part('plunger', explode=(-40, -30, 40)); p.cyl(9, 46, (-34, 10, 104), 'z', 'steel_bright', 1, 28); p.box((14, 14, 12), (-34, 10, 80), 'steel', 1); p.mark((-34, 0, 100))
    for k, z in (('link', 70), ('link_b', -130)):
        p = m.part(k, (px, 10, z), explode=(0, -70, 0)); a = rad(th0); d = V((cos(a), 0, sin(a)))
        for s in (-1, 1): p.box((L + 14, 4, 13), (px + d.x * L / 2, 10 + s * 11, z + d.z * L / 2), 'steel', 1.6, r=(0, -th0, 0))
        for q in (0, L): p.cyl(4.6, 44, (px + d.x * q, 10, z + d.z * q), 'y', 'steel_bright', .6, 20)
        p.mark((px + d.x * L / 2, -3, z + d.z * L / 2))
    ex = px + L * cos(rad(th0)); dz = L * sin(rad(th0))
    p = m.part('ramp', explode=(56, 0, 0))
    p.ext([(ex - 6, 200), (ex + 3, 200), (ex + 14, 150), (ex + 14, -230), (ex + 3, -280), (ex - 6, -280)][::-1], 46, (0, 10, 0), 'y', 'steel', 1.6)
    p.cutbox((16, 34, 430), (ex - 2, 10, -40)); p.box((3, 40, 340), (ex + 15, 10, -40), 'rubber', 1); p.mark((ex + 10, -14, 60))
    p = m.part('stop', explode=(0, -70, 0)); p.cyl(9, 14, (px + 2, 10, 24), 'x', 'rubber', 2, 28); p.cyl(9, 14, (px + 2, 10, -180), 'x', 'rubber', 2, 28); p.mark((px + 9, 2, 24))
    # the landing lock
    p = m.part('lock', explode=(96, 0, 0)); p.box((58, 44, 170), (92, 10, -40), 'paint_grey', 2.4); p.text('LOCK', 9, (92, -12.6, 20), '-y', 'print_white'); [p.bolt(5, (92 + sx * 22, -12, -40 + sz * 76), 'y', -1, 'pan', washer=False) for sx in (-1, 1) for sz in (-1, 1)]; p.mark((104, -13, -90))
    p = m.part('roller', (70, 10, 6), explode=(60, -50, 0))
    c0 = (ex + 14 + 3 + 13 - 1, -44)  # pressed by the cam when out
    dx, dzr = c0[0] - 70, c0[1] - 6; l_ = math.hypot(dx, dzr); an = math.degrees(math.atan2(dzr, dx))
    p.box((l_ + 14, 6, 12), (70 + dx / 2, -15, 6 + dzr / 2), 'steel', 1.6, r=(0, -an, 0)); p.cyl(5.4, 14, (70, -12, 6), 'y', 'steel_bright', .6, 20); p.cyl(13, 20, (c0[0], 0, c0[1]), 'y', 'rubber', 1.6, 40); p.cyl(4.6, 34, (c0[0], -4, c0[1]), 'y', 'steel_bright', .6, 20); p.mark((c0[0], -11, c0[1]))
    p = m.part('bolt', explode=(150, 0, 0)); p.box((66, 18, 18), (130, 10, -40), 'steel_bright', 1.4); p.mark((150, 0, -40))
    p = m.part('door', explode=(210, 0, 0)); p.box((36, 40, 330), (180, 10, -40), 'paint_light', 2); p.cutbox((30, 22, 22), (166, 10, -40)); p.mark((184, -10, 80))
    # everything is drawn with the coil off (cam out); the clip starts on the move, coil on
    N = 10
    def link(u): return th0 + (th1 - th0) * u
    def ramp(u): a = rad(link(u)); return (L * cos(a) - L * cos(rad(th0)), 0, L * sin(a) - dz)
    # roller follows the cam: free position is 15 mm nearer
    free = math.degrees(15 / l_) * 1.0
    def seq(f, times):
        out = []
        for t, u in times: out.append((t, *f(u)))
        return out
    path = [(0, 1), (1.4, 1)] + [(1.4 + .05 * i, 1 - i / N) for i in range(1, N + 1)] + [(5, 0)] + [(5 + .05 * i, i / N) for i in range(1, N + 1)] + [(7, 1)]
    hit = lambda u: max(0, 1 - u / .66)  # how far the roller is pushed
    ln = lambda u: ((0, 0, 0), ((0, 1, 0), -(link(u) - th0)))
    m.clip('work', 7, {'link': seq(ln, path), 'link_b': seq(ln, path), 'ramp': seq(lambda u: (ramp(u), None), path), 'plunger': seq(lambda u: ((0, 0, 26 * u), None), path),
                       'roller': seq(lambda u: ((0, 0, 0), ((0, 1, 0), free * (1 - hit(u)))), path), 'bolt': seq(lambda u: ((26 * (1 - hit(u)), 0, 0), None), path),
                       'coil': glow((0, 1), (1.4, 0), (5.05, 1), (7, 1)), 'door': [(0, *STILL), (2.6, *STILL), (3.2, (60, 0, 0), None), (4, (60, 0, 0), None), (4.6, *STILL), (7, *STILL)]})
    m.cam['pose'] = None
    # too little voltage: the cam is pulled only half way and the bolt goes only half in
    k = .45; half = [(0, 0), (1.4, 0)] + [(1.4 + .05 * i, k * i / N) for i in range(1, N + 1)] + [(4.6, k)] + [(4.6 + .05 * i, k * (1 - i / N)) for i in range(1, N + 1)] + [(6, 0)]
    m.clip('fault', 6, {'link': seq(ln, half), 'link_b': seq(ln, half), 'ramp': seq(lambda u: (ramp(u), None), half), 'plunger': seq(lambda u: ((0, 0, 26 * u), None), half), 'roller': seq(lambda u: ((0, 0, 0), ((0, 1, 0), free * (1 - hit(u)))), half), 'bolt': seq(lambda u: ((26 * (1 - hit(u)), 0, 0), None), half), 'coil': glow((0, 0), (1.4, .35), (4.6, 0), (6, 0))})
    return m
