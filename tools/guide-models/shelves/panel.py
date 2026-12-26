"""Control panel: what the panel shelf sells that the guide has not drawn as a product."""
from shelves._common import *


def cabinet(m): from parts import cabinet as c; m.borrow(c, None)
def closed(m):
    """The panel as it leaves the workshop: shut, with its isolator and lamps, its plan pocket and glands."""
    m.camera(az=-54, el=13); W, D, H = 620, 250, 940
    p = m.part('box'); p.box((W, D, H), (0, 0, H / 2 + 40), 'paint_light', 4); p.box((W - 10, 20, H - 10), (0, -D / 2 - 10, H / 2 + 40), 'paint_light', 5, seg=3); p.box((W - 4, 5, H - 4), (0, -D / 2 - .4, H / 2 + 40), 'print_black', .5)
    for x in (-W / 2 + 40, W / 2 - 40): p.box((50, D - 10, 40), (x, 0, 20), 'paint_dark', 3)
    for i in range(8): p.box((3, 130, 9), (W / 2 + .6, 0, 700 + i * 24), 'print_black', .8)
    for i in range(8): p.box((3, 130, 9), (W / 2 + .6, 0, 170 + i * 24), 'print_black', .8)
    f = -D / 2 - 20; [p.cyl(15, 8, (W / 2 - 34, f - 4, z), 'y', 'steel', 1.4, 40) for z in (230, 790)]; [p.box((3, 2, 16), (W / 2 - 34, f - 8.6, z), 'print_black', 0) for z in (230, 790)]; [p.cyl(8, 90, (-W / 2 - 3, f + 8, z), 'z', 'steel', 1.4, 24) for z in (190, 830)]
    p = m.part('switch'); p.box((112, 6, 112), (0, f - 3, 560), 'plastic_yellow', 4); p.cyl(40, 14, (0, f - 12, 560), 'y', 'plastic_red', 3, 64); p.box((22, 26, 84), (0, f - 28, 560), 'plastic_red', 6, r=(0, 0, 0)); p.text('I ON', 13, (0, f - 6.4, 606), '-y'); p.text('0', 13, (46, f - 6.4, 560), '-y')
    p = m.part('lamps')
    for x, c in ((-90, 'led_red'), (0, 'led_amber'), (90, 'led_green')): p.tube(24, 17, 10, (x, f - 5, 770), 'y', 'steel', 1.4, 48); p.cyl(17.4, 20, (x, f - 8, 770), 'y', c, 5, 48); p.box((50, 1.4, 14), (x, f - .6, 730), 'aluminium', .3)
    for x, t in ((-90, 'L1'), (0, 'L2'), (90, 'L3')): p.text(t, 11, (x, f - 1.6, 729.5), '-y')
    p = m.part('signs'); p.ext([(-52, 0), (52, 0), (0, 90)], 2, (0, f - 1, 330), 'y', 'plastic_yellow', 1); p.ext([(4, 74), (-13, 34), (0, 36), (-7, 10), (14, 46), (1, 44)], .8, (0, f - 2.4, 330), 'y', 'print_black', 0)
    p.box((230, 2, 50), (0, f - 1, 240), 'aluminium', 1); p.text('LIFT CONTROL PANEL', 16, (0, f - 2.4, 249), '-y'); p.text('380 V  50 Hz  5.5 kW', 13, (0, f - 2.4, 229), '-y')
    p = m.part('glands'); [(p.cyl(17, 24, (x, 10, H + 52), 'z', 'plastic_black', 2, 6), p.sweep([(x, 10, H + 60), (x, 12, H + 110), (x + 8, 30, H + 180)], 10, c, 12)) for x, c in ((-190, 'wire_black'), (-120, 'wire_black'), (-50, 'wire_grey'))]


def card(m): from parts import control_card as c; m.borrow(c, None)
def inverter(m): from parts import inverter as c; m.borrow(c, None)
def contactor(m): from parts import contactor as c; m.borrow(c, None)
def overload(m): from parts import overload as c; m.borrow(c, None)
def relay(m): from parts import relay as c; m.borrow(c, None)
def phase(m): from parts import phase_relay as c; m.borrow(c, None)


def transformer(m):
    from parts import bridge, transformer as t
    m.borrow(t, None, hide=('leads', 'wires', 'primary_wires', 'secondary_wires')); lo, hi = m.extent()
    m.borrow(bridge, None, move=Matrix.Translation((hi.x + 78, lo.y - 74, 0)) @ rot((0, 0, 14)), ground=lo.z)
    m.camera(az=-56, el=20)


def mcb(p, x, poles, amp, mat='white_gloss', handle='plastic_blue', z=0):
    """A DIN-rail breaker, 17.6 mm a pole, facing -y."""
    w = 17.6; W = w * poles
    side = [(35, -41), (-9, -41), (-9, -23.5), (-31, -23.5), (-33, -21), (-33, 21), (-31, 23.5), (-9, 23.5), (-9, 41), (35, 41)]
    for i in range(poles):
        cx = x - W / 2 + w * (i + .5); p.ext([(a, b + z) for a, b in side], w - .5, (cx, 0, 0), 'x', mat, .9)
        for s in (-1, 1):
            p.hole(4.4, 16, (cx, -9, z + s * 32), 'y', n=28); terminal(p, (cx, -4, z + s * 32), 7.4)
            p.box((9.4, 13, 1.2), (cx, 8, z + s * 41.1), 'print_black', .2); p.box((7.4, 11, 1.4), (cx, 8, z + s * 41.3), 'copper', .2)
        p.box((8.6, 1.4, 19), (cx, -33, z + 4), 'print_black', .3)
        p.ext([(-31, z + 1), (-44, z + 9), (-45.5, z + 13), (-41, z + 14.5), (-30, z + 9)], 7.4, (cx, 0, 0), 'x', handle, .8)
        p.box((5, .4, 3), (cx, -33.1, z + 16.6), 'led_red', 0)
    if poles > 1: p.box((W - 9, 5, 5.4), (x, -42.6, z + 11.6), handle, 1.2)
    p.text(amp, 7.6, (x - W / 2 + w / 2 + (0 if poles == 1 else 2), -33.3, z - 11), '-y'); p.text('6000', 3.6, (x - W / 2 + w / 2 + (0 if poles == 1 else 2), -33.3, z - 17.6), '-y')
    if poles > 1: p.text('400V~', 4.4, (x + w / 2, -33.3, z - 11), '-y'); p.text('IEC 60898', 3.6, (x + w / 2, -33.3, z - 17.6), '-y')


def breakers(m):
    m.camera(az=-60, el=17)
    p = m.part('rail'); rail(p, 134, (-24, 28, 41))
    p = m.part('earth'); mcb(p, -60, 2, 'C40', handle='plastic_black', z=41.5); p.box((8.6, 5, 8.6), (-51.2, -35, 28.5), 'plastic_yellow', 1.2); p.text('T', 6, (-51.2, -37.8, 28.5), '-y')
    p = m.part('three'); mcb(p, -14, 3, 'C32', z=41.5)
    p = m.part('one'); mcb(p, 24, 1, 'C16', z=41.5)
    p = m.part('wires')
    for i, c in enumerate(('wire_red', 'wire_yellow', 'wire_blue')): x = -14 + (i - 1) * 17.6; p.sweep([(x, 8, 82), (x, 8, 94), (x, 10, 108), (x + 3, 18, 126)], 3.1, c, 12)
    # a moulded-case breaker for the main supply stands behind them
    p = m.part('main')
    with Placed(p, 62, 78, 75, -4):
        p.box((92, 62, 132), (0, 0, 0), 'plastic_dark', 2.4); p.box((92.4, 52, 74), (0, -12, 0), 'plastic_dark', 2.4); p.box((40, 10, 60), (0, -42, 0), 'plastic_black', 2)
        p.box((11, 26, 13), (0, -52, 13), 'plastic_black', 2, r=(-16, 0, 0)); p.box((6, 1, 9), (0, -64, 17), 'print_white', .2, r=(-16, 0, 0))
        for s in (-1, 1):
            for i in (-1, 0, 1): p.box((21, 20, 27), (i * 29, -24, s * 53), 'plastic_black', 1); p.cyl(8, 10, (i * 29, -31, s * 53), 'y', 'zinc', .8, 6); p.box((18, 5, 26), (i * 29, -20, s * 61), 'copper', .8)
        label(p, 24, 30, (34, -38.4, 0)); p.text('100A', 9, (34, -38.9, 5), '-y'); p.text('3P 25kA', 5, (34, -38.9, -6), '-y'); p.text('ON', 6, (0, -47.2, 23), '-y', 'print_white'); p.text('OFF', 6, (0, -47.2, -23), '-y', 'print_white')


def battery(p, w, d, h, volts='12V', amps='7Ah', mat='plastic_dark'):
    """A sealed lead battery standing at the origin, its face to -y."""
    p.box((w, d, h - 6), (0, 0, h / 2 - 3), mat, 2.4); p.box((w - 1.4, d - 1.4, 7), (0, 0, h - 4), mat, 1.6)
    for s, c in ((-1, 'plastic_red'), (1, 'plastic_black')):
        p.box((15, 14, 4), (s * (w / 2 - 14), -d / 2 + 13, h), c, 1); p.box((6.3, .9, 10), (s * (w / 2 - 14), -d / 2 + 13, h + 6), 'zinc', .2)
    label(p, w * .8, h * .62, (0, -d / 2 - .1, h * .48), mat='print_white'); p.box((w * .8, .7, h * .17), (0, -d / 2 - .3, h * .705), 'plastic_blue', 0)
    p.text('SEALED LEAD-ACID', w * .07, (0, -d / 2 - .8, h * .705), '-y', 'print_white'); p.text(volts, h * .19, (-w * .2, -d / 2 - .5, h * .47), '-y'); p.text(amps, h * .19, (w * .17, -d / 2 - .5, h * .47), '-y', 'plastic_blue')
    p.text('+', h * .15, (-w * .32, -d / 2 - .5, h * .26), '-y', 'plastic_red'); p.text('-', h * .15, (w * .32, -d / 2 - .5, h * .27), '-y')


def rescue(m):
    """Brings the car to a floor when the mains fail: its box, and the battery it runs on."""
    m.camera(az=-58, el=15)
    p = m.part('box'); W, D, H = 330, 150, 420
    p.box((W, D, H), (0, 0, H / 2 + 6), 'paint_light', 3); p.box((W - 14, 5, H - 14), (0, -D / 2 - 2, H / 2 + 6), 'paint_light', 2.4)
    for x in (-W / 2 + 22, W / 2 - 22): p.box((26, D, 8), (x, 0, 4), 'paint_dark', 1.4)
    for i in range(9): p.box((3, 74, 6), (W / 2 + .4, 6, 110 + i * 15), 'print_black', .6)
    p.box((206, 4, 118), (0, -D / 2 - 6, 320), 'plastic_dark', 3); p.box((104, 1.6, 44), (-34, -D / 2 - 8.4, 340), 'display', .6)
    p.text('BATTERY', 11, (-34, -D / 2 - 9.4, 350), '-y', 'led_green', .1); p.text('24.6 V', 14, (-34, -D / 2 - 9.4, 332), '-y', 'led_green', .1)
    for i, (c, t) in enumerate((('led_green', 'MAINS'), ('led_amber', 'CHARGE'), ('led_red', 'RESCUE'))): z = 358 - i * 22; p.cyl(5, 4, (42, -D / 2 - 9, z), 'y', c, 1, 24); p.text(t, 8, (71, -D / 2 - 8.3, z), '-y', 'print_white')
    for i in range(4): p.cyl(7.6, 5, (-76 + i * 28, -D / 2 - 9, 288), 'y', 'plastic_grey', 1.2, 28)
    label(p, 206, 62, (0, -D / 2 - 5, 214), mat='plastic_green'); p.text('EMERGENCY RESCUE', 14.5, (24, -D / 2 - 5.8, 224), '-y', 'print_white'); p.text('220 / 380 V', 13, (24, -D / 2 - 5.8, 202), '-y', 'print_white')
    p.ext([(-84, 193), (-70, 193), (-70, 216), (-62, 216), (-77, 236), (-92, 216), (-84, 216)], .8, (0, -D / 2 - 5.6, 0), 'y', 'print_white', 0)
    p.box((44, 6, 60), (-104, -D / 2 - 6, 120), 'plastic_black', 2); p.box((26, 10, 42), (-104, -D / 2 - 9, 120), 'plastic_red', 3, r=(8, 0, 0)); p.cyl(9, 12, (W / 2 - 24, -D / 2 - 8, 130), 'y', 'steel', 1, 32); p.box((2, 1, 9), (W / 2 - 24, -D / 2 - 14.4, 130), 'print_black', 0)
    for i in range(3): p.cyl(12, 20, (-70 + i * 40, 20, 0), 'z', 'plastic_black', 2, 24)
    q = m.part('battery')
    with Placed(q, 262, -78, 0, 14): battery(q, 181, 77, 167, '12V', '18Ah')
    q = m.part('leads'); a = at(262, -78, 0, 14)
    for s, c in ((-1, 'wire_red'), (1, 'wire_black')): e = a @ V((s * 76, -26, 176)); q.sweep([e, e + V((-6, 6, 26)), e + V((-60 - s * 6, 40, 40)), V((W / 2 + 26, 0, 96 + s * 6)), V((W / 2 - 2, 4, 80 + s * 9))], 3.4, c, 12); q.box((9, 9, 14), e + V((0, 0, 2)), 'plastic_red' if s < 0 else 'plastic_black', 1.4)


def batteries(m):
    m.camera(az=-60, el=18)
    p = m.part('big')
    with Placed(p, -46, 54, 0, 8): battery(p, 181, 77, 167, '12V', '18Ah')
    p = m.part('small')
    with Placed(p, -96, -54, 0, 14): battery(p, 151, 65, 94, '12V', '7Ah', 'plastic_grey')
    p = m.part('charger')  # a perforated metal supply with its terminals
    with Placed(p, 92, -38, 0, -12):
        p.box((112, 46, 150), (0, 0, 78), 'aluminium', 1.2); p.small = True
        for i in range(9):
            for j in range(10): p.cyl(3.1, .6, (-42 + i * 10.5, -23.1, 46 + j * 10), 'y', 'print_black', 0, 6)
        p.small = False; strip(p, 7, (0, -14, 22), 13, (20, 22), 'plastic_black'); led(p, (47, -24, 37), 2.4)
        label(p, 66, 34, (56.2, 0, 98), 'x')
        for i, t in enumerate(('AC 220V', 'DC 12V 5A')): p.text(t, 8, (56.7, 0, 105 - i * 13), 'x')
    p = m.part('leads'); a = at(92, -38, 0, -12)
    for i, c in enumerate(('wire_red', 'wire_black')): s = a @ V((-26 + i * 13, -26, 15)); p.sweep([s, s + V((-4, -14, -6)), s + V((-24, -34, -11)), V((-20, -118 - i * 8, 3)), V((-58, -132 - i * 9, 3))], 2.6, c, 10); e = V((-62, -133 - i * 9, 3.4)); p.box((22, 6.4, 6.4), e + V((-8, -1, 0)), 'plastic_red' if not i else 'plastic_black', 1.4, r=(0, 0, 14))
