"""A whole lift controller, door open: each voltage has its own devices and its own wires."""
from parts._common import *
from parts import _devices as D


def duct(p, a, b, w=40):
    x0, z0 = a; x1, z1 = b
    if x0 == x1: p.box((w, 46, abs(z1 - z0)), (x0, -23, (z0 + z1) / 2), 'plastic_grey', 1)
    else: p.box((abs(x1 - x0), 46, w), ((x0 + x1) / 2, -23, z0), 'plastic_grey', 1)


def build():
    m = Model('cabinet', scale=.004); m.camera(az=-66, el=9)
    W, H = 640, 900
    p = m.part('box', explode=(0, 150, 0)); p.box((W, 8, H), (0, 24, 0), 'paint_light', 2); p.box((W + 8, 220, 8), (0, -82, H / 2), 'paint_light', 2); p.box((W + 8, 220, 8), (0, -82, -H / 2), 'paint_light', 2); [p.box((8, 220, H), (s * W / 2, -82, 0), 'paint_light', 2) for s in (-1, 1)]; p.mark((W / 2, -120, 300))
    p = m.part('door', explode=(-120, 0, 0)); p.box((22, W, H), (-W / 2 - 18, -192 - W / 2 + 10, 0), 'paint_light', 4, r=(0, 0, 0)); p.box((14, 26, 90), (-W / 2 - 34, -192 - W + 60, 0), 'plastic_black', 4); p.mark((-W / 2 - 6, -400, 200))
    p = m.part('plate', explode=(0, 60, 0)); p.box((W - 30, 3, H - 30), (0, 14, 0), 'galvanized', .6)
    for a, b in (((-280, -420), (-280, 420)), ((280, -420), (280, 420)), ((-260, 130), (260, 130)), ((-260, -110), (260, -110)), ((-260, -300), (260, -300)), ((-260, 416), (260, 416))): duct(p, a, b)
    for z in (212, -12, -205): p.box((480, 6, 35), (0, 6, z), 'galvanized', 1)
    p.mark((280, -46, 60))
    p = m.part('power', explode=(0, -120, 0))  # 380 V
    D.breaker(p, -214, 214, -22, 3, 'C32'); D.module(p, -160, 214, -22, 36, name='R S T'); D.inverter(p, -56, 280, 0, 128, 236)
    for i, n in enumerate(('U', 'D')): D.contactor(p, -224 + i * 52, -14, -22, n)
    D.overload(p, -224, -76, -24)
    for i, c in enumerate(('wire_red', 'wire_yellow', 'wire_blue')):
        p.sweep([(-232 + i * 18, -40, 254), (-232 + i * 18, -44, 292), (-250 + i * 8, -40, 330), (-268 + i * 8, -30, 380), (-268 + i * 8, -20, 432)], 4, c, 10)
        p.sweep([(-232 + i * 18, -40, 172), (-234 + i * 16, -48, 150), (-238 + i * 13, -50, 90), (-237 + i * 13, -50, 26)], 4, c, 10)
        p.sweep([(-237 + i * 13, -50, -100), (-237 + i * 13, -52, -136), (-240 + i * 13, -48, -240), (-240 + i * 13, -44, -330)], 4, 'wire_black', 10)
    p.mark((-224, -82, 4))
    p = m.part('transformer', explode=(0, -150, 0)); D.transformer(p, 196, 330, -26, 116, 92); p.mark((196, -66, 330))
    p = m.part('safety', explode=(0, -120, 0))  # 110 V
    D.fuses(p, 70, 212, -22, 2); [D.relay(p, -104 + i * 32, -14, -22) for i in range(3)]
    for i in range(3): p.sweep([(60 + i * 9, -46, 250), (60 + i * 9, -52, 270), (120 + i * 6, -50, 288), (150 + i * 9, -48, 390 - i * 2)], 2.6, 'wire_red', 8)
    p.sweep([(61, -46, 172), (60, -52, 154), (10, -52, 120), (-100, -52, 60), (-104, -40, 18)], 2.6, 'wire_red', 8); p.sweep([(-72, -40, -44), (-72, -48, -70), (-60, -50, -140), (-40, -46, -250), (-38, -40, -340)], 2.6, 'wire_red', 8); p.mark((-72, -62, -12))
    p = m.part('card', explode=(0, -170, 0)); D.card(p, 96, 6, -20, 240, 190); p.mark((102, -36, 28))
    p = m.part('low', explode=(0, -120, 0))  # 24 V
    D.module(p, 214, 212, -22, 40, ('led_green',), '24V DC')
    for i in range(3): p.sweep([(205 + i * 8, -46, 172), (205 + i * 8, -52, 150), (200 + i * 6, -52, 128), (180 + i * 8, -44, 98)], 2.2, 'wire_blue' if i == 1 else 'wire_white', 8)
    for i in range(10): p.sweep([(6 + i * 19, -36, -92), (6 + i * 19, -46, -110), (0 + i * 20, -48, -200), (-20 + i * 24, -42, -330)], 1.8, 'wire_grey', 6)
    p.mark((222, -48, 226))
    p = m.part('brake', explode=(0, -120, 0))  # DC for the brake and the cam
    D.bridge(p, 130, 212, -14); D.contactor(p, -196, -206, -22, 'BR'); D.relay(p, -140, -206, -22)
    for i, c in enumerate(('wire_yellow', 'wire_black')): p.sweep([(122 + i * 16, -30, 204), (122 + i * 16, -46, 170), (60 - i * 8, -52, 134), (-150 - i * 8, -54, 70), (-190 - i * 10, -54, -100), (-190 - i * 12, -50, -168)], 3, c, 8); p.sweep([(-203 + i * 13, -50, -240), (-203 + i * 13, -52, -270), (-180 + i * 13, -48, -310), (-180 + i * 13, -44, -340)], 3, c, 8)
    p.mark((130, -28, 212))
    p = m.part('light', explode=(0, -120, 0)); D.breaker(p, -84, -206, -22, 1, 'C10'); D.breaker(p, -65, -206, -22, 1, 'C6'); p.box((42, 40, 60), (-20, -10, -206), 'plastic_white', 2); [p.cyl(3, 6, (-20 + s * 8, -30, -206), 'y', 'print_black', 0, 14) for s in (-1, 1)]
    for i, c in enumerate(('wire_brown', 'wire_blue')): p.sweep([(-84 + i * 19, -44, -240), (-84 + i * 19, -50, -270), (-80 + i * 14, -46, -310), (-80 + i * 14, -42, -340)], 2.6, c, 8)
    p.mark((-74, -66, -200))
    p = m.part('earth', explode=(0, -90, 0)); p.box((150, 8, 14), (180, -8, -206), 'copper_plain', 1); [p.bolt(6, (118 + i * 14, -12, -206), 'y', -1, 'pan', washer=False) for i in range(10)]
    for i in range(5): p.sweep([(118 + i * 28, -18, -210), (118 + i * 28, -26, -240), (130 + i * 24, -30, -300), (130 + i * 24, -28, -400)], 2.8, 'wire_green', 8)
    p.mark((230, -14, -206))
    p = m.part('terminals', explode=(0, -120, 0)); strip(p, 38, (0, -14, -366), 13.4, (34, 46), 'plastic_grey'); p.mark((180, -34, -356))
    order = (('power', 0), ('safety', 1.6), ('low', 3.2), ('brake', 4.8), ('light', 6.4))
    m.clip('work', 8, {k: glow((0, 0), (t + .2, .8), (t + 1.7, 0), (8, 0)) for k, t in order}); return m
