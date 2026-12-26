"""Hydraulic lift drive: tank with its submerged pump, valve block, hose with burst valve, and the jack."""
from parts._common import *


def build():
    m = Model('hydraulic', scale=.004); m.camera(az=-58, el=15); m.ghost = ['tank']
    p = m.part('tank', explode=(-60, 90, 0)); p.box((560, 380, 430), (-160, 0, -90), 'paint_body', 8); p.cutbox((544, 364, 440), (-160, 0, -70)); p.cutbox((300, 60, 240), (-230, -190, -100)); [p.box((60, 60, 30), (-160 + sx * 230, sy * 140, -320), 'rubber', 6) for sx in (-1, 1) for sy in (-1, 1)]; p.mark((100, -190, -200))
    p = m.part('window', explode=(-60, -190, 0)); p.box((330, 5, 270), (-230, -192, -100), 'clear', 1); [p.bolt(10, (-230 + sx * 154, -194, -100 + sz * 124), 'y', -1, 'cap', washer=False) for sx in (-1, 1) for sz in (-1, 0, 1)]; p.mark((-90, -194, 10))
    p = m.part('oil', explode=(-60, 0, -30)); p.box((542, 362, 250), (-160, 0, -178), 'oil', 2); p.mark((-350, -182, -90))
    p = m.part('motor', explode=(-60, -230, -40)); p.cyl(74, 190, (-300, -40, -190), 'x', 'steel_dark', 5, 56); [p.tube(77, 74, 6, (-380 + i * 20, -40, -190), 'x', 'steel_dark', 1, 48) for i in range(9)]; p.mark((-300, -112, -170))
    p = m.part('pump', explode=(-20, -230, -40)); p.cyl(52, 110, (-150, -40, -190), 'x', 'aluminium', 4, 48); p.cyl(34, 30, (-80, -40, -190), 'x', 'steel', 3, 36); p.cyl(46, 60, (-40, -40, -190), 'x', 'galvanized', 3, 40); p.sweep([(-150, -20, -140), (-150, -10, -60), (-150, 0, 40), (-120, 0, 140)], 13, 'steel_bright', 12); p.mark((-150, -92, -170))
    p = m.part('lid', explode=(-60, 0, 90)); p.box((580, 400, 12), (-160, 0, 132), 'paint_dark', 4); p.cyl(26, 40, (-370, 100, 156), 'z', 'plastic_black', 5, 32); p.mark((-300, -120, 140))
    p = m.part('valve', explode=(-20, -60, 190)); p.box((170, 130, 120), (-100, -20, 200), 'aluminium', 6); [p.bolt(12, (-100 + sx * 66, -86, 200 + sz * 42), 'y', -1, 'cap', washer=False) for sx in (-1, 1) for sz in (-1, 1)]; p.mark((-64, -86, 170))
    p = m.part('coil', explode=(-20, -60, 260)); [(p.box((46, 46, 54), (x, 10, 290), 'plastic_black', 5), p.cyl(9, 70, (x, 10, 292), 'z', 'zinc', 1, 20), p.nut(12, (x, 10, 328), 'z')) for x in (-150, -90, -30)]; p.mark((-90, -14, 296))
    p = m.part('gauge', explode=(-90, -110, 200)); p.cyl(40, 26, (-150, -104, 262), 'y', 'steel', 4, 48); p.cyl(35, 3, (-150, -118.4, 262), 'y', 'print_white', .5, 48); p.box((3, 2, 30), (-142, -121, 270), 'plastic_red', .2, r=(0, 40, 0)); p.cyl(6, 40, (-150, -96, 216), 'z', 'brass', 1, 16); p.text('bar', 12, (-150, -120.4, 246), '-y'); p.mark((-126, -120, 278))
    p = m.part('handpump', explode=(-140, -60, 190)); p.box((54, 60, 80), (-250, -30, 180), 'paint_grey', 5); p.box((16, 14, 250), (-268, -66, 280), 'steel', 3, r=(0, -24, 0)); p.cyl(15, 80, (-332, -66, 422), 'z', 'plastic_red', 6, 24, r=(0, -24, 0)); p.mark((-262, -76, 260))
    p = m.part('lowering', explode=(40, -130, 170)); p.cyl(17, 34, (-40, -100, 226), 'y', 'plastic_red', 5, 32); p.mark((-40, -118, 226))
    p = m.part('hose', explode=(40, 0, 60)); p.sweep([(-14, 0, 200), (40, 0, 204), (110, 10, 190), (170, 30, 60), (200, 50, -160), (260, 60, -262), (330, 60, -270), (376, 60, -270)], 17, 'rubber', 16); [p.cyl(21, 40, q, 'x', 'zinc', 2, 6) for q in ((4, 0, 200), (366, 60, -270))]; p.mark((190, 30, -60))
    p = m.part('burst', explode=(40, -120, 0)); p.box((60, 70, 64), (404, 60, -270), 'brass', 5); p.cyl(16, 30, (404, 14, -270), 'y', 'zinc', 2, 6); p.mark((404, 6, -260))
    p = m.part('cylinder', explode=(130, 0, 0)); p.cyl(66, 560, (500, 60, -40), 'z', 'paint_dark', 5, 64); p.box((220, 200, 26), (500, 60, -326), 'paint_dark', 4); p.mark((500, -6, 60))
    p = m.part('seal', explode=(130, 0, 90)); p.cyl(74, 56, (500, 60, 252), 'z', 'steel', 5, 64); [p.bolt(9, c, 'z', 1, 'cap', washer=False) for c in p.ring(8, 60, (500, 60, 280))]; p.cyl(44, 8, (500, 60, 284), 'z', 'rubber', 2, 48); p.mark((500, -14, 252))
    p = m.part('ram', explode=(130, 0, 200)); p.cyl(40, 420, (500, 60, 300), 'z', 'steel_bright', 3, 56); p.box((190, 90, 24), (500, 60, 518), 'steel', 4); p.mark((500, 20, 420))
    m.clip('work', 8, {'ram': hold((0,), (1.2,), (3.6, (0, 0, 190)), (5, (0, 0, 190)), (7.2,), (8,)), 'motor': glow((0, 0), (.9, .9), (3.7, 0), (8, 0)), 'pump': glow((0, 0), (1, .7), (3.7, 0), (8, 0)), 'hose': glow((0, 0), (1.2, .5), (3.8, 0), (5.1, .4), (7.2, 0), (8, 0)), 'coil': glow((0, 0), (1, .6), (3.7, 0), (5, 1), (7.2, 0), (8, 0))})
    # a leaking valve or seal: the car sinks and the pump keeps lifting it back
    sink = hold((0, (0, 0, 190)), (.6, (0, 0, 190)), (3, (0, 0, 130)), (3.8, (0, 0, 190)), (4.4, (0, 0, 190)), (6.6, (0, 0, 135)), (7, (0, 0, 135)))
    m.clip('fault', 7, {'ram': sink, 'seal': glow((0, 0), (.7, .7), (3, .3), (4.4, .7), (7, .7)), 'motor': glow((0, 0), (3, .9), (3.8, 0), (7, 0)), 'pump': glow((0, 0), (3, .7), (3.8, 0), (7, 0))})
    return m
