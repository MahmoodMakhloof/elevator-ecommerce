"""Panel devices at panel detail: enough to recognise in a cabinet, light enough to fill one. All face -y."""
from parts._common import *


def breaker(p, x, z, y=0, poles=1, amp='C16'):
    w = 18 * poles
    p.box((w - .6, 44, 82), (x, y + 6, z), 'plastic_light', 1); p.box((w - .6, 26, 45), (x, y - 26, z), 'plastic_light', 1)
    p.box((w - 7, 12, 7), (x, y - 42, z + 4), 'plastic_blue', 1); p.text(amp, 5, (x, y - 39.3, z - 10), '-y')
    for i in range(poles):
        for s in (-1, 1): terminal(p, (x - w / 2 + 9 + 18 * i, y - 16, z + s * 33), 7)


def contactor(p, x, z, y=0, name='K1'):
    p.box((45, 52, 80), (x, y + 2, z), 'plastic_grey', 1.4); p.box((45, 34, 56), (x, y - 38, z), 'plastic_dark', 1.6); p.box((13, 4, 12), (x, y - 55.6, z + 6), 'plastic_white', .6); p.text(name, 7, (x, y - 55.3, z - 12), '-y', 'print_white')
    for s in (-1, 1): [terminal(p, (x + i * 13, y - 25, z + s * 33), 7.4) for i in (-1, 0, 1)]


def overload(p, x, z, y=0):
    p.box((45, 60, 46), (x, y - 6, z), 'plastic_dark', 1.6); p.cyl(6, 5, (x + 9, y - 38, z + 5), 'y', 'plastic_yellow', .6, 24); p.box((8, 5, 8), (x - 11, y - 38, z + 5), 'plastic_blue', .6)
    [terminal(p, (x + i * 13, y - 37, z - 15), 6.4) for i in (-1, 0, 1)]


def relay(p, x, z, y=0, on=True):
    p.box((27, 26, 74), (x, y + 6, z), 'plastic_dark', 1.2); p.box((22, 32, 28), (x, y - 22, z), 'clear', .8); p.box((15, 24, 20), (x, y - 20, z), 'copper', 1.6); p.cyl(1.8, 2, (x + 7, y - 38.6, z + 9), 'y', 'led_green' if on else 'led_off', .3, 14)
    for s in (-1, 1): [terminal(p, (x + i * 8.4, y - 7, z + s * 28), 5) for i in (-1, 0, 1)]


def module(p, x, z, y=0, w=36, lamps=('led_green', 'led_red', 'led_amber'), name='RST'):
    p.box((w, 50, 88), (x, y + 4, z), 'plastic_light', 1.2); p.box((w - 5, 2, 46), (x, y - 21.6, z), 'plastic_dark', .3); p.cyl(5.4, 5, (x - 6, y - 24, z + 8), 'y', 'plastic_grey', .6, 24); p.text(name, 6, (x, y - 22.8, z - 14), '-y', 'print_white')
    for i, c in enumerate(lamps): p.cyl(1.7, 2, (x + 9, y - 23, z + 14 - i * 8), 'y', c, .3, 14)
    for s in (-1, 1): [terminal(p, (x + i * 11, y - 21.6, z + s * 34), 6) for i in (-1, 0, 1)]


def transformer(p, x, z, y=0, w=104, h=92):
    p.box((w, 46, h), (x, y, z), 'steel_dark', 1); p.small = True; [p.box((w + .6, .5, h + .6), (x, y - 20 + i * 4, z), 'print_black', 0) for i in range(11)]; p.small = False
    p.box((w - 40, 70, h - 40), (x, y, z), 'copper', 6, seg=3); p.box((w - 38, 72, 22), (x, y, z), 'plastic_yellow', 5, seg=3); strip(p, 8, (x, y - 14, z + h / 2 + 8), 12, (16, 14), 'plastic_light')


def bridge(p, x, z, y=0):
    p.box((56, 14, 52), (x, y + 10, z), 'aluminium', .8); [p.box((56, 14, 1.6), (x, y + 22, z - 22 + i * 7.4), 'aluminium', .2) for i in range(7)]; p.box((28, 11, 28), (x, y - 3, z), 'chip', 1.2); [p.box((1.2, 9, 5), (x + a * 9, y - 12, z + b * 9), 'silver', .1) for a in (-1, 1) for b in (-1, 1)]


def fuses(p, x, z, y=0, n=4):
    for i in range(n): p.box((17, 52, 78), (x + (i - (n - 1) / 2) * 18, y, z), 'plastic_dark', 1); p.box((13, 8, 40), (x + (i - (n - 1) / 2) * 18, y - 28, z), 'plastic_grey', 1.4); p.cyl(1.5, 2, (x + (i - (n - 1) / 2) * 18, y - 32.6, z + 13), 'y', 'led_amber', .2, 12)


def card(p, x, z, y=0, w=230, h=165):
    p.box((w, 2, h), (x, y, z), 'pcb', .3); p.box((52, 12, 24), (x + 6, y - 7, z + 22), 'plastic_black', .6); p.text('602', 17, (x + 6, y - 13.4, z + 22), '-y', 'led_red', .1)
    strip(p, 12, (x, y - 8, z - h / 2 + 10), w / 12.6, (14, 15), 'plastic_green'); strip(p, 12, (x - 8, y - 8, z + h / 2 - 10), w / 13.4, (14, 15), 'plastic_green')
    for i in range(7): p.box((18, 16, 22), (x - w * .4 + i * 23, y - 9, z + h / 2 - 34), 'plastic_blue' if i < 5 else 'plastic_black', .8)
    p.small = True; [p.cyl(1.7, 2, (x - w * .42 + i * w / 13, y - 2, z - h / 2 + 26), 'y', 'led_green', .2, 12) for i in range(12)]
    [p.cyl(7, 22, (x + w * .4, y - 12, z + dz), 'y', 'plastic_black', .6, 24) for dz in (6, 26)]; p.box((20, 3, 20), (x - w * .3, y - 2.6, z + 12), 'chip', .4); p.small = False


def inverter(p, x, z, y=0, w=130, h=250, d=130):
    p.box((w, d, h), (x, y - d / 2 + 34, z), 'plastic_dark', 3); p.box((w, 10, h * .66), (x, y - d + 30, z + h * .17), 'plastic_light', 3); f = y - d + 24
    p.box((56, 6, 66), (x, f - 3, z + h * .27), 'plastic_black', 2); p.box((44, 1, 20), (x, f - 6.4, z + h * .34), 'display', .3); p.text('50.0', 14, (x, f - 7.2, z + h * .335), '-y', 'led_green', .1); [p.box((11, 2, 8), (x + a * 15, f - 6.6, z + h * .2 - b * 12), 'plastic_grey', .6) for a in (-1, 0, 1) for b in (0, 1)]
    [p.box((1.2, 60, 3), (x + s * w / 2, y - 26, z + 20 + i * 9), 'print_black', 0) for s in (-1, 1) for i in range(8)]
