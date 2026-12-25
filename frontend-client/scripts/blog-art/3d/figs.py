"""Inner pictures: mostly the cover scenes seen from a working angle, with part positions saved for the numbered pins.
python3 -I figs.py <figure> hi|lo"""
import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from paths import *
import scenes,scenes2,scenes3,scenes4,scenes5,scenes6,tower as TW
from tower import *; from kit import _obj; import kit
NAME,Q=sys.argv[-2],sys.argv[-1]; scenes.name,scenes.q=NAME,Q
MODS=(scenes,scenes2,scenes3,scenes4,scenes5,scenes6,TW)
_cam=kit.camera; _start=scenes.start; _render=kit.render
def view(scene,size,cam,pins,hi=48,extra=None,**kw):
    """build a scene, but with this size, this camera and these pins"""
    def start2(w=1280,h=720,hi_=None,lo=20,pct=56,**k): return _start(size[0],size[1],hi=hi,lo=lo,pct=min(56,int(100*716/max(size))+8))
    got={}
    for m in MODS:
        m.start=start2; m.camera=lambda *a,**k: None; m.done=lambda p=None: got.update(p or {})
    f=None
    for m in reversed(MODS):
        if hasattr(m,scene): f=getattr(m,scene); break
    f()
    if extra: extra(got)
    a,k=cam; c=_cam(*a,**k)
    if kw.get('ortho'): c.data.type='ORTHO'; c.data.ortho_scale=kw['ortho']
    if kw.get('exposure') is not None: bpy.context.scene.view_settings.exposure=kw['exposure']
    P=dict(pins) if pins else {}; 
    for key,v in list(P.items()):
        if v is None: P[key]=got[key]
    bpy.context.view_layer.update(); _render(OUT+NAME+('' if Q=='hi' else '_lo')+'.png'); json.dump({q:project(v) for q,v in P.items()},open(OUT+NAME+'.json','w'))
C=lambda *a,**k:(a,k)

def f_parts(): view('spare_parts_prices',(1280,900),C((0.045,-0.22,1.02),(0.045,-0.055,0.0),lens=36),dict(contactor=(-0.30,0.105,0.05),lock=(-0.09,0.135,0.05),rope=(0.155,0.115,0.03),sheave=(0.385,0.075,0.06),card=(-0.215,-0.115,0.01),battery=(0.055,-0.080,0.1),button=(0.235,-0.10,0.01),shoe=(0.415,-0.135,0.05),encoder=(0.012,-0.205,0.04),roller=(0.150,-0.205,0.02),sensor=(0.34,-0.235,0.01)))
def f_cutaway(): view('cutaway',(1080,1620),C((-3.9,-16.6,5.3),(-0.50,0,3.93),lens=45.5),{k:None for k in ('machine','cabinet','governor','rails','ropes','car','cwt','ldoor','buffer','sling','cop')},exposure=0.12)
def f_genuine(): view('genuine_parts',(1280,800),C((0.075,-0.50,0.185),(0.060,0.03,0.060),lens=48,fstop=9,focus=(0.05,0.0,0.06)),dict(label=(-0.095,0.030,0.05),screw=(0.092,-0.005,0.105),clean=(0.115,-0.035,0.045),dull=(0.245,-0.05,0.045)))
def nameplate():
    s,mm=scenes.start(); world('#cfd8e4','#8b97a6',0.22); geared(mm,0,0,0); machine_room(mm,[(-0.49,-0.33,0.11,0.19),(0.09,-0.33,0.11,0.19)],cabs=(0.6,1.5),winx=-1.0)
    P=(0.46,-0.158,0.315); box((0.30,0.006,0.20),(P[0],P[1]+0.002,P[2]),mm.steel,bevel=0.002); decal(TX('nameplate'),(0.285,0.188),(P[0],P[1]-0.0022,P[2]),'Y-',rough=0.34,metal=0.35,name='np')
    for sx in (-1,1):
        for sz in (-1,1): cyl(0.0055,0.004,(P[0]+sx*0.137,P[1]-0.004,P[2]+sz*0.087),'Y',mm.dsteel,bevel=0.001,n=24)
    quiet(area((-0.6,-1.6,1.5),(P[0],0,0.3),0.9,26,'#fff2e2')); quiet(area((1.9,-1.4,1.6),(0.4,0,0.4),0.9,24,'#d9e6ff'),True); scenes.done()
scenes.nameplate=nameplate
def f_nameplate():
    X,Y,Z=0.46,-0.162,0.315; view('nameplate',(1280,800),C((0.36,-0.98,0.47),(0.44,0,0.335),lens=62,fstop=5,focus=(0.46,-0.16,0.315)),dict(kw=(X-0.115,Y,Z+0.047),v=(X-0.115,Y,Z+0.028),a=(X-0.115,Y,Z+0.010),rpm=(X-0.115,Y,Z-0.0085),load=(X-0.115,Y,Z-0.027),speed=(X-0.115,Y,Z-0.045),sn=(X-0.115,Y,Z-0.064)))
def f_rope(): view('when_to_replace',(1280,800),C((-0.052,-0.190,0.150),(-0.018,-0.012,0.006),lens=48,fstop=9,focus=(-0.02,-0.02,0.018)),dict(new=(0.060,0.030,0.026),broken=(-0.032,-0.024,0.027),rust=(0.045,-0.030,0.026),rule=(0.02,-0.075,0.001)))
def f_price():
    def one(): 
        s,mm=scenes.start(); world('#eef3f9','#c9d3df',0.50); P=tower(mm,0,n=1,kind='mr',level=0,landing_=2.2); backdrop(mm); tower_lights(0,2.6); P['ldoor']=(-1.0,-0.475,1.25); scenes.done(P)
    scenes.oneT=one; view('oneT',(1280,1180),C((-3.3,-13.2,4.4),(-0.55,0,2.62),lens=49),{k:None for k in ('machine','cabinet','rails','car','cwt','ldoor','governor','buffer')},exposure=0.12)
def f_stages(): view('stages',(1280,820),C((-2.8,-28.5,6.6),(-0.10,0,3.78),lens=47.5),dict(s1=(-7.35,-1,-1.9),s2=(-2.95,-1,-1.9),s3=(1.45,-1,-1.9),s4=(5.85,-1,-1.9)),exposure=0.12)
def f_types():
    keys=('mr_machine','mr_cwt','mrl_machine','mrl_cwt','mrl_cabinet','hyd_unit','hyd_piston'); view('elevator_types',(1280,860),C((-1.6,-22.5,5.2),(-0.35,0,4.00),lens=37),{k:None for k in keys},exposure=0.12)
def f_cabinet(): view('control_card',(1280,860),C((0.02,-1.75,1.36),(0.0,-0.03,1.285),lens=43,fstop=11,focus=(0,-0.05,1.3)),dict(display=(-0.093,-0.035,1.605),leds=(-0.250,-0.03,1.625),inverter=(0.205,-0.16,1.640),breakers=(-0.285,-0.08,1.235),contactors=(-0.025,-0.09,1.235),relays=(0.272,-0.07,1.245),trafo=(-0.27,-0.10,0.945),terminals=(0.115,-0.05,0.945)))
def f_card(): view('control_card',(1280,900),C((-0.135,-0.66,1.600),(-0.152,-0.03,1.548),lens=52,fstop=11,focus=(-0.15,-0.03,1.55)),dict(top=(-0.235,-0.04,1.650),leds=(-0.243,-0.03,1.625),display=(-0.093,-0.035,1.605),keys=(-0.093,-0.03,1.575),cpu=(-0.173,-0.03,1.565),relays=(-0.208,-0.045,1.491),out=(-0.190,-0.04,1.457)))
def f_points(): view('elevator_machine',(1280,860),C((-0.52,-2.15,1.02),(0.27,0.0,0.42),lens=40,fstop=9,focus=(0.2,-0.2,0.45)),dict(brake=(0.365,-0.13,0.79),oil=(0.12,-0.135,0.245),sheave=(0.05,-0.40,0.70),ropes=(-0.24,-0.35,0.12),motor=(0.74,-0.12,0.70),pads=(-0.31,-0.17,-0.02)))
def safety():
    s,mm=scenes.start(); world('#f4f7fb','#cfd8e3',0.42); studio(mm,'#d9e0e9',size=8); governor(mm,-0.52,0.10,0.0,1.55); machine.MM=mm
    for x in (0.02,0.24): cyl(0.10,0.02,(x,0.12,0.01),'Z',mm.navy,bevel=0.002); spring(x,0.12,0.02,0.46,0.068,mm.red,8,0.0145); cyl(0.082,0.022,(x,0.12,0.49),'Z',mm.dsteel,bevel=0.003)
    with G() as g: p_lock(mm)
    g.place((-0.36,-0.42,0),(0,0,R(14)),1.45)
    # safety gear block with its wedges on a piece of rail
    with G() as g:
        box((0.15,0.11,0.24),(-0.095,0,0.14),mm.navy,bevel=0.006); box((0.15,0.11,0.24),(0.095,0,0.14),mm.navy,bevel=0.006); box((0.34,0.10,0.024),(0,0.0,0.275),mm.navy,bevel=0.004)
        for q in (-1,1): box((0.020,0.085,0.15),(q*0.0185,0,0.13),mm.steel,bevel=0.002); bolts((q*0.095,-0.056,0.14),'Y',0.055,4,mm.steel,0.009,0.012,start=R(45))
        trail(mm,0,0.052,0.0,0.62,'y-',1.0)
    g.place((0.66,0.05,0),(0,0,R(-14)),1.15)
    with G() as g: p_button(mm,'1',False)
    for o in g.o: bpy.data.objects.remove(o)
    with G() as g: box((0.075,0.050,0.11),(0,0,0.055),mat('lsB','#2b3036',0,0.4),bevel=0.004); box((0.012,0.016,0.10),(0.0,-0.030,0.125),mm.steel,bevel=0.002,rot=(0,R(28),0)); cyl(0.020,0.014,(0.026,-0.032,0.172),'Y',mat('nylR','#d6322a',0,0.4),bevel=0.002,n=40)
    g.place((0.10,-0.42,0),(0,0,R(-16)),1.35)
    quiet(area((-1.4,-1.4,2.0),(0,0,0.2),1.1,62,'#fff4e6'),True); quiet(area((1.5,-0.6,1.6),(0,0,0.2),0.9,30,'#e2ecff'),True); quiet(area((0,1.6,1.4),(0,0,0.2),0.9,20),True); scenes.done()
scenes.safety=safety
def f_safety(): view('safety',(1280,820),C((-0.10,-1.95,1.05),(0.045,0.0,0.215),lens=43,fstop=11,focus=(0,-0.1,0.2)),dict(governor=(-0.52,0.05,0.46),buffer=(0.13,0.05,0.40),lock=(-0.40,-0.44,0.07),gear=(0.72,-0.05,0.18),limit=(0.10,-0.45,0.12)),exposure=0.15)

def f_plan():
    view('shaft_dimensions',(1280,1120),C((0,0.0,9.0),(0,0.0001,0),lens=50),dict(wl=(-0.875,0.35,0.52),wr=(0.875,0.35,0.52),db=(0.62,-0.925,0.52),dt=(0.62,0.925,0.52),ol=(-0.45,-1.145,0.52),orr=(0.45,-1.145,0.52),cl=(-0.59,-0.35,-0.6),cr=(0.59,-0.35,-0.6)),ortho=3.1,exposure=0.35,extra=lambda g: box((1.75,1.85,0.02),(0,0,-1.6),mat('pf','#8e99a5',0,0.9,emit=0.22),bevel=0))
def f_section():
    def sec():
        s,mm=scenes.start(); world('#eef3f9','#c9d3df',0.52); P=tower(mm,0,n=2,kind='mrl',level=0,landing_=1.35); backdrop(mm); tower_lights(0,3.2); scenes.done(P)
    scenes.sec=sec; X=0.975+0.2; view('sec',(1080,1500),C((0.0,-30,2.95),(-0.18,0,2.95),lens=50),dict(pit0=(X,-0.95,-1.25),pit1=(X,-0.95,0.0),fl1=(X,-0.95,2.9),top=(X,-0.95,7.05),L0=(-2.525,-0.95,0.0),L1=(-2.525,-0.95,2.9),ww0=(-0.975,-0.95,-1.45),ww1=(0.975,-0.95,-1.45)),ortho=9.6,exposure=0.12)
def f_swing():
    X=1.62; f=-0.26; view('doors',(1280,1060),C((1.05,-2.75,1.32),(1.50,-0.10,1.13),lens=33,fstop=9,focus=(1.5,-0.3,1.1)),dict(closer=(1.80,-0.50,2.0),glass=(1.62,-0.55,1.30),handle=(1.37,-0.72,1.05),frame=(1.14,-0.30,1.75),call=(2.39,-0.28,1.08),sill=(1.45,-0.25,0.01)),exposure=0.34)
def header():
    """the running gear of a centre-opening automatic door, seen from the shaft side"""
    s,mm=scenes.start(); world('#eef3f9','#c9d3df',0.45); w=mat('hdW','#c9ced3',0,0.85,bump=0.3,bscale=30); stl=imgmat('wSteel',TEX+'steel.webp',0.9,1.0,0.32); z=mat('zinc','#c3c6bf',1.0,0.34,var=0.08)
    box((4,0.1,3),(0,0.17,0.2),w,bevel=0); box((2.05,0.012,0.24),(0,0.06,0.62),z,bevel=0.002); box((2.05,0.05,0.012),(0,0.035,0.745),z,bevel=0.002); 
    box((1.98,0.012,0.030),(0,0.030,0.60),mm.steel,bevel=0.003); box((1.98,0.030,0.006),(0,0.045,0.585),z,bevel=0)
    bl=mat('belt','#1a1c1f',0,0.6)
    for q in (-1,1):
        cyl(0.042,0.022,(q*0.92,0.020,0.69),'Y',mm.dark,bevel=0.003); cyl(0.012,0.045,(q*0.92,0.010,0.69),'Y',mm.steel,bevel=0.001,n=6)
        # hanger plate with rollers, panel below
        x=q*0.36; plate_=box((0.40,0.010,0.20),(x,0.004,0.52),z,bevel=0.003)
        for r_ in (-0.14,0.14):
            with G() as g: p_roller(mm,0.036)
            g.place((x+r_,0.030,0.651),(R(90),0,0),1.0); cyl(0.009,0.05,(x+r_,0.0,0.651),'Y',mm.steel,bevel=0.001,n=6); 
            with G() as g: cyl(0.016,0.014,(0,0,0),'Y',mat('nyl2','#e9e6da',0,0.4),bevel=0.002,n=36)
            g.place((x+r_,0.030,0.570))
        for r_ in (-0.15,0.15): cyl(0.011,0.05,(x+r_,-0.004,0.435),'Z',mm.steel,bevel=0.001,n=24); cyl(0.016,0.012,(x+r_,-0.004,0.445),'Z',mm.steel,bevel=0.001,n=6)
        box((0.655,0.030,1.4),(q*0.360,0.0,-0.285),stl,bevel=0.004)
    tube([(-0.92,0.020,0.732),(0.92,0.020,0.732)],0.0040,bl); tube([(-0.92,0.020,0.648),(0.92,0.020,0.648)],0.0040,bl)
    box((0.05,0.03,0.030),(-0.30,0.012,0.732),mm.dsteel,bevel=0.002); box((0.05,0.03,0.030),(0.30,0.012,0.648),mm.dsteel,bevel=0.002)
    # motor and controller on the left
    with G() as g: motor(-0.09,0.09,0,0,0.052,mm.dark,mm)
    g.place((-0.60,0.035,0.845),(0,0,0),1.15); box((0.34,0.07,0.12),(0.42,0.03,0.845),mm.dark,bevel=0.006); 
    for k,c_ in enumerate(('#38d06f','#f2b01e')): cyl(0.006,0.004,(0.33+k*0.03,-0.007,0.875),'Y',mat('hl'+c_,c_,emit=8),bevel=0,n=20)
    for k in range(6): box((0.018,0.012,0.022),(0.40+k*0.024,-0.008,0.815),mat('conn','#3aa35a',0,0.45),bevel=0.001)
    # lock: hook on the hanger and its contact on the track plate
    y=mat('hkY','#e8b51c',0,0.4); 
    with G() as g: plate([(-0.02,-0.018),(0.15,-0.018),(0.15,0.004),(0.128,0.004),(0.128,-0.004),(0.02,0.018),(-0.02,0.018)],0.012,y)
    g.place((0.045,-0.012,0.560),(R(90),0,0)); cyl(0.013,0.03,(0.045,-0.018,0.560),'Y',mm.steel,bevel=0.001,n=6); box((0.09,0.035,0.055),(-0.05,-0.008,0.565),mm.dark,bevel=0.004); box((0.05,0.004,0.012),(-0.045,-0.027,0.575),mat('copp','#c9802f',1.0,0.3),bevel=0.001)
    # rollers of the coupler on the right panel
    for q in (-1,1): cyl(0.024,0.030,(0.205+q*0.030,-0.030,0.335+q*0.045),'Y',mm.rubber,bevel=0.003,n=44); cyl(0.008,0.034,(0.205+q*0.030,-0.030,0.335+q*0.045),'Y',mm.steel,bevel=0.001,n=6)
    box((0.12,0.010,0.17),(0.205,-0.014,0.335),z,bevel=0.003)
    quiet(area((-1.4,-1.9,1.8),(0,0,0.5),1.0,46,'#fff4e6'),True); quiet(area((1.6,-1.5,1.4),(0,0,0.5),0.9,24,'#e2ecff'),True); scenes.done()
scenes.header=header
def f_header(): view('header',(1280,760),C((-0.22,-2.05,0.92),(0.0,0,0.50),lens=36,fstop=11,focus=(0,0,0.55)),dict(motor=(-0.60,-0.03,0.88),belt=(-0.10,0.018,0.734),roller=(0.22,0.0,0.651),track=(0.70,0.025,0.60),lock=(0.10,-0.03,0.568),contact=(-0.05,-0.03,0.575),coupler=(0.235,-0.05,0.38),control=(0.42,-0.01,0.86),panel=(-0.36,-0.016,0.15)),exposure=0.2)
def f_cabin():
    view('cabin_decor',(1280,960),C((0.46,-0.44,1.42),(-0.13,1.0,1.15),lens=15.8),dict(cop=(-0.69,0.36,1.35),wall=(-0.69,1.05,1.60),back=(0.35,1.44,0.55),mirror=(0.15,1.44,1.65),rail=(-0.25,1.39,0.92),ceil=(0.10,0.70,2.24),floor=(0.05,0.75,0.0)),extra=lambda g: [bpy.data.objects.remove(o) for o in list(bpy.data.objects) if False])
def f_pano(): view('external_panoramic',(1280,860),C((-3.0,-6.4,5.6),(0.12,-0.7,7.35),lens=39),dict(glass=(-0.35,-1.58,8.9),frame=(1.02,-1.6,9.35),car=(0.10,-1.35,6.75),light=(0.20,-1.2,8.72),rail=(-0.88,-0.55,9.2)))
def access_types():
    s,mm=scenes.start(); world('#f4f7fb','#cfd8e3',0.50); studio(mm,'#d5dde7')
    k=mat('rdr','#14171b',0,0.18,coat=0.8)
    with G() as g: reader(mm,0,0,0)
    g.place((-0.225,0.055,0.0),(R(-90),0,R(4)))
    # keypad
    with G() as g:
        box((0.082,0.020,0.132),(0,-0.010,0),k,bevel=0.008,seg=4)
        for i,t in enumerate(('1','2','3','4','5','6','7','8','9','*','0','#')):
            x,z=(i%3-1)*0.0225,0.038-(i//3)*0.0255; box((0.0185,0.004,0.0205),(x,-0.0215,z),mat('kpb','#c9ced4',0.6,0.35),bevel=0.0028,seg=3); decal(digits_tex('k'+{'*':'st','#':'ha'}.get(t,t),t,(120,130),fg=(20,26,34),bg=(200,205,211),fs=84),(0.0115,0.0125),(x,-0.0237,z),'Y-',rough=0.35,name='kp%d'%i)
    g.place((-0.095,0.055,0.0),(R(-90),0,R(-2)))
    # fingerprint reader
    from PIL import Image,ImageDraw
    im=Image.new('RGB',(400,480),(16,26,40)); d=ImageDraw.Draw(im)
    for q in range(6): e=22+q*29; d.arc([200-e,230-e*1.15,200+e,230+e*1.15],178-q*3,362+q*3,fill=(90,200,255),width=10); d.line([(200-e,232),(200-e+q*5,300+q*17)],fill=(90,200,255),width=10); d.line([(200+e,232),(200+e-q*4,310+q*15)],fill=(90,200,255),width=10)
    im.save(HERE+'/tex_fp.png')
    with G() as g: box((0.082,0.020,0.132),(0,-0.010,0),k,bevel=0.008,seg=4); box((0.044,0.004,0.054),(0,-0.0212,0.012),mm.steel,bevel=0.004); decal(TX('fp'),(0.036,0.0432),(0,-0.0234,0.012),'Y-',emit=1.6,rough=0.1,name='fpd'); cyl(0.003,0.002,(0,-0.0212,-0.040),'Y',mat('rledg','#38d06f',emit=8),bevel=0,n=20)
    g.place((0.035,0.055,0.0),(R(-90),0,R(3)))
    for t,x,y,a in (('card',0.170,0.075,10),('card2',0.185,0.020,-8)):
        with G() as g: card(mm,t)
        g.place((x,y,0.0),(0,0,R(a)))
    with G() as g: remote(mm)
    g.place((0.045,-0.085,0),(0,0,R(-24)),1.1)
    with G() as g: fob(mm)
    g.place((-0.055,-0.085,0),(0,0,R(190)),1.1)
    with G() as g: fob(mm,'#e0a313')
    g.place((-0.120,-0.070,0),(0,0,R(150)),1.1)
    # controller board
    with G() as g: mainboard(0,0,0,mm,w=0.30,h=0.215,display='12',seed=5)
    g.place((0.185,-0.085,0.003),(R(-90),0,R(-6)),0.46)
    table_light(0.42); s.view_settings.exposure=0.15; scenes.done()
scenes.access_types=access_types
def f_access(): view('access_types',(1280,800),C((0.004,-0.43,0.47),(0.018,-0.010,0.0),lens=39,fstop=13,focus=(0,0,0)),dict(reader=(-0.225,0.055,0.022),keypad=(-0.095,0.055,0.024),finger=(0.035,0.055,0.024),card=(0.170,0.075,0.001),fob=(-0.055,-0.085,0.005),remote=(0.045,-0.085,0.012),board=(0.185,-0.085,0.006)))
def f_checklist(): view('choose_company',(1280,860),C((0.045,-2.44,1.44),(0.015,-2.105,0.93),lens=36,fstop=5,focus=(0.02,-2.14,0.92)),{},hi=52)
def f_cop():
    view('cabin_decor',(1280,1000),C((0.44,0.30,1.24),(-0.70,0.365,1.195),lens=23.5,fstop=9,focus=(-0.69,0.36,1.2)),dict(display=(-0.684,0.36,1.63),floors=(-0.679,0.36,1.226),alarm=(-0.677,0.324,0.8595),open=(-0.677,0.396,0.8595),speaker=(-0.684,0.36,0.70)),hi=50,extra=speaker)
def speaker(g):
    mm=M()
    for i in range(7):
        for j in range(7):
            if (i-3)**2+(j-3)**2<11: cyl(0.0030,0.003,(-0.6865,0.36+(i-3)*0.0135,0.70+(j-3)*0.0135),'X',mm.rubber,bevel=0,n=12)
def f_cop_old(): view('cab_old',(1280,1000),C((0.44,0.30,1.24),(-0.70,0.365,1.195),lens=23.5,fstop=9,focus=(-0.69,0.36,1.2)),{},hi=50)
def home_types():
    s,mm=scenes.start(); world('#eef4fb','#d5dbe2',0.55); w=mat('villaW','#efe9df',0,0.85,bump=0.12,bscale=60); oak=imgmat('oakT',TX('oak'),0.8,0.0,0.36,coat=0.3); bl=mat('blk','#17191c',0.6,0.35); al=mm.alu; wn=imgmat('wWalnut',TEX+'walnut.webp',0.75,0.0,0.32,coat=0.5)
    boards(-4.4,4.4,-3.2,1.6); box((10,0.1,5),(0,1.65,2.5),w,bevel=0); g=mat('lglass','#e4f1f6',0,0.015,trans=1.0,ior=1.08)
    # 1. glass shaft with a steel frame
    X,Y,a,H=-2.12,0.45,0.56,3.7
    for sx in (-1,1):
        for sy in (-1,1): box((0.05,0.05,H),(X+sx*a,Y+sy*a,H/2),bl,bevel=0.004)
    for z in (0.03,1.35,2.55,H-0.05):
        for sy in (-1,1): box((2*a,0.045,0.05),(X,Y+sy*a,z),bl,bevel=0.003)
        for sx in (-1,1): box((0.045,2*a,0.05),(X+sx*a,Y,z),bl,bevel=0.003)
    for sx in (-1,1): box((0.010,2*a-0.05,H-0.1),(X+sx*a,Y,H/2),g,bevel=0)
    box((2*a-0.05,0.010,H-0.1),(X,Y+a,H/2),g,bevel=0); box((2*a-0.05,0.010,H-2.6),(X,Y-a,(H+2.55)/2),g,bevel=0)
    box((0.96,0.96,0.06),(X,Y,0.07),wn,bevel=0.003); box((0.96,0.96,0.07),(X,Y,2.18),mm.white,bevel=0.004); box((0.96,0.03,2.05),(X,Y+0.47,1.12),wn,bevel=0.002); box((0.6,0.6,0.006),(X,Y,2.142),mat('cabL','#fff0d8',emit=13),bevel=0); quiet(area((X,Y,2.1),(X,Y,0),0.6,16,'#ffeccc'))
    for sx in (-1,1):
        for sy in (-1,1): box((0.028,0.028,2.08),(X+sx*0.465,Y+sy*0.465,1.12),mm.steel,bevel=0.002)
    # 2. vacuum lift: a clear cylinder with aluminium ribs
    X,Y,r,H=0.0,0.45,0.60,3.45; pg=mat('pve','#eaf4f8',0,0.015,trans=1.0,ior=1.06)
    lathe([(r-0.006,0.05),(r,0.05),(r,H-0.42),(r-0.006,H-0.42)],(X,Y,0),'Z',pg,n=128)
    for k in range(6): q=2*math.pi*(k+0.5)/6; box((0.055,0.040,H),(X+(r+0.004)*math.cos(q),Y+(r+0.004)*math.sin(q),H/2),al,bevel=0.008,rot=(0,0,q))
    for z in (0.04,1.32,2.55,H-0.40,H-0.02): lathe([(r-0.012,-0.025),(r+0.018,-0.025),(r+0.018,0.025),(r-0.012,0.025)],(X,Y,z),'Z',al,n=128)
    cyl(r-0.01,0.34,(X,Y,H-0.21),'Z',mm.dark,bevel=0.01,n=96)
    for k in range(5): lathe([(r-0.008,-0.006),(r+0.002,-0.006),(r+0.002,0.006),(r-0.008,0.006)],(X,Y,H-0.33+k*0.055),'Z',al,n=96)
    cyl(r-0.055,0.05,(X,Y,0.09),'Z',al,bevel=0.004,n=96); cyl(r-0.055,0.10,(X,Y,2.24),'Z',al,bevel=0.01,n=96); cyl(r-0.16,0.006,(X,Y,2.186),'Z',mat('cabL','#fff0d8',emit=13),bevel=0,n=64); quiet(area((X,Y,2.15),(X,Y,0),0.5,13,'#fff2de'))
    bk=lathe([(r-0.075,0.12),(r-0.060,0.12),(r-0.060,2.19),(r-0.075,2.19)],(X,Y,0),'Z',mat('pveW','#dfe5ea',0.2,0.3,coat=0.3),n=96)
    bpy.context.view_layer.update(); bm=bmesh.new(); bm.from_mesh(bk.data); bmesh.ops.delete(bm,geom=[v for v in bm.verts if v.co.y<0.16],context='VERTS'); bm.to_mesh(bk.data); bm.free()
    box((0.05,0.03,0.30),(X+0.40,Y-0.10+0.30,1.12),mm.steel,bevel=0.006)
    # 3. stair lift: steps, rail, chair
    X0,Y0=1.35,0.85; st=mat('stS','#f1ede5',0,0.6); n=7; rn,rs=0.27,0.175
    for k in range(n): x=X0+0.35+k*rn; box((rn+0.03,1.05,0.04),(x,Y0,(k+1)*rs-0.02),oak,bevel=0.004); box((rn,1.03,(k+1)*rs-0.04),(x+0.01,Y0,((k+1)*rs-0.04)/2),st,bevel=0)
    d=Vector((rn,0,rs)).normalized(); A=Vector((X0-0.10,Y0-0.42,0.16)); B=A+d*2.35
    tube([tuple(A),tuple(B)],0.034,al)
    for t in (0.15,0.55,0.92): p=A+(B-A)*t; tube([tuple(p),(p.x,p.y,max(0.02,p.z-0.24))],0.012,al)
    C0=A+d*0.62+Vector((0,-0.02,0.10)); lea=mat('leath','#2f4a5c',0,0.45,coat=0.2,bump=0.12,bscale=260)
    box((0.30,0.22,0.24),(C0.x,C0.y-0.02,C0.z+0.06),mm.white,bevel=0.03,seg=5); box((0.46,0.44,0.075),(C0.x,C0.y-0.27,C0.z+0.26),lea,bevel=0.030,seg=6); box((0.46,0.075,0.50),(C0.x,C0.y-0.045,C0.z+0.55),lea,bevel=0.030,seg=6,rot=(R(-6),0,0))
    for q in (-1,1): box((0.05,0.34,0.035),(C0.x+q*0.255,C0.y-0.24,C0.z+0.47),mm.dark,bevel=0.012,seg=4); box((0.030,0.05,0.22),(C0.x+q*0.255,C0.y-0.10,C0.z+0.37),mm.white,bevel=0.008)
    box((0.34,0.26,0.022),(C0.x,C0.y-0.44,C0.z-0.17),mm.dark,bevel=0.008); box((0.05,0.05,0.30),(C0.x,C0.y-0.26,C0.z-0.03),mm.white,bevel=0.010,rot=(R(24),0,0))
    cyl(0.012,0.02,(C0.x-0.255,C0.y-0.38,C0.z+0.495),'Z',mat('alarm','#f2b01e',0,0.35,emit=0.6),bevel=0.002,n=28)
    quiet(area((-3.6,-3.4,3.4),(0,0.4,1.2),2.0,170,'#fff4e6'),True); quiet(area((3.8,-3.0,2.8),(0.4,0.4,1.0),1.6,90,'#e4edff'),True); s.view_settings.exposure=0.30; scenes.done()
scenes.home_types=home_types
def f_home(): view('home_types',(1280,860),C((-0.10,-6.2,1.75),(0.02,0.4,1.66),lens=34.5,fstop=11,focus=(0,0.4,1.4)),dict(glass=(-2.12,-0.11,1.0),pve=(0,-0.15,1.0),stair=(1.82,0.0,0.85)),exposure=0.28)
def f_hydraulic(): view('hydraulic',(1280,900),C((-0.30,-2.55,1.14),(0.05,0.10,0.76),lens=34,fstop=9,focus=(-0.1,-0.2,0.7)),{k:None for k in ('tank','motor','valve','gauge','hose','cylinder','piston','rail')})
def f_used(): view('used_elevator',(1280,860),C((-0.62,-2.10,1.12),(0.16,0.0,0.60),lens=37,fstop=9,focus=(0.0,-0.2,0.6)),dict(sheave=(-0.36,-0.31,0.80),gear=(-0.42,0.0,0.79),brake=(0.065,-0.03,0.97),plate=(0.40,-0.06,0.83),base=(0.55,-0.10,0.24),tag=(0.36,-0.225,0.68)))
def f_freight(): view('freight_car_lifts',(1280,900),C((-1.15,-4.1,1.62),(0.18,0,1.22),lens=29,fstop=9,focus=(0.2,0.2,1.0)),dict(door=(-0.70,-0.17,2.56),light=(-0.55,1.2,2.48),bumper=(-0.35,2.80,0.80),floor=(-0.60,0.9,0.0),sign=(1.87,-0.16,1.72),call=(1.77,-0.17,1.22),jamb=(1.31,-0.18,1.60)))
def oil_colors():
    s,mm=scenes.start(); world('#f7f9fc','#d5dde7',0.75); studio(mm,'#e4e9f0'); box((3,0.05,2),(0,0.55,0.9),mat('bk','#eef2f7',0,0.7),bevel=0); gl=mat('vial','#ffffff',0,0.0,trans=1.0,ior=1.45)
    for x,c_,h,al,sc in ((-0.165,'#e6a52a',0.105,1.0,0),(-0.055,'#8a4a12',0.105,1,0),(0.055,'#1c120b',0.105,1,1),(0.165,'#cdb98f',0.105,1,2)):
        lathe([(0.0360,0.1095),(0.0384,0.1095),(0.0384,0.150),(0.0360,0.150)],(x,0,0),'Z',gl,n=128); lathe([(0,0),(0.037,0),(0.0386,0.0025),(0.0386,0.0046),(0,0.0046)],(x,0,0),'Z',gl,n=96); cyl(0.0384,h,(x,0,0.0045+h/2),'Z',mat('oilc'+c_,c_,0,0.08,coat=1.0,trans=0.35 if sc==0 and c_=='#e6a52a' else 0.0,ior=1.2,emit=0.12 if c_!='#1c120b' else 0),bevel=0.0010,n=128); cyl(0.0400,0.020,(x,0,0.160),'Z',mm.dark,bevel=0.003,n=72)
        if sc==1:
            random.seed(3)
            for _ in range(70): a=random.uniform(0,6.28); r=0.0384; z=random.uniform(0.008,0.026); cyl(random.uniform(0.0005,0.0012),0.0008,(x+r*math.cos(a),r*math.sin(a),z),'Y',mat('brz','#d9a441',1.0,0.2),bevel=0,n=8)
        if sc==2:
            random.seed(4)
            for _ in range(44): a=random.uniform(3.2,6.2); r=0.0378; z=random.uniform(0.100,0.112); lathe([(0.0022*math.sin(R(b)),0.0022*math.cos(R(b))) for b in range(0,181,30)],(x+r*math.cos(a),r*math.sin(a),z),'Z',mat('foam','#f1e8d2',0,0.4),n=12)
    quiet(area((-0.5,-0.55,0.75),(0,0,0.08),0.5,6.5,'#fff7ee'),True); quiet(area((0.6,-0.25,0.5),(0,0,0.08),0.4,3,'#e8f0ff'),True); b=quiet(area((0,0.46,0.25),(0,0,0.08),0.7,5.5)); scenes.done()
scenes.oil_colors=oil_colors
def f_oil(): view('oil_colors',(1280,760),C((0.0,-0.78,0.185),(0,0,0.082),lens=62,fstop=11,focus=(0,-0.03,0.08)),dict(a=(-0.165,-0.036,0.060),b=(-0.055,-0.036,0.060),c=(0.055,-0.036,0.060),d=(0.165,-0.036,0.060)),exposure=0.1)
def f_elderly():
    def ex(g):
        mm=M(); w=mat('seat','#e9edf1',0,0.35,coat=0.3); box((0.40,0.36,0.030),(0.46,1.05,0.48),w,bevel=0.012,seg=4,rot=(0,0,R(90))); box((0.030,0.40,0.36),(0.672,1.05,0.70),w,bevel=0.010,seg=3)
        for q in (-0.15,0.15): tube([(0.66,1.05+q,0.30),(0.36,1.05+q,0.465)],0.009,mm.steel)
        stl=bpy.data.materials['wSteel']; box((0.016,0.52,0.115),(-0.692,0.78,1.02),stl,bevel=0.003)
        for k,t in enumerate(('G','1','2','3')): 
            with G() as g_: p_button(mm,t,t=='1')
            g_.place((-0.683,0.60+k*0.09,1.02),(0,R(90),0)); 
            for o in g_.o: pass
        cyl(0.026,0.010,(-0.680,0.985,1.02),'X',mat('alarm','#f2b01e',0,0.35,emit=0.6),bevel=0.002,n=48)
        for o in list(bpy.data.objects):
            if o.name.startswith('wc'): bpy.data.objects.remove(o)
    view('elderly_lift',(1280,960),C((0.10,-1.55,1.45),(-0.03,0.8,0.98),lens=20),dict(door=(-0.50,-0.18,1.75),rail=(-0.05,1.39,0.92),seat=(0.46,1.05,0.50),panel=(-0.68,0.80,1.02),mirror=(-0.20,1.44,1.70),sill=(0.05,-0.12,0.0)),extra=ex,exposure=0.36)
def f_electric(): view('electricity',(1280,760),C((-0.14,-1.36,1.61),(-0.075,0,1.545),lens=37,fstop=11,focus=(0,-0.08,1.53)),dict(meter=(-0.50,-0.10,1.645),main=(0.032,-0.08,1.698),branch=(0.115,-0.08,1.698),contactor=(0.05,-0.10,1.462),phase=(0.215,-0.08,1.485),pipe=(-0.25,-0.05,1.46)))
def f_oldup(): view('old_building',(1280,860),C((-1.95,-1.95,1.62),(0.42,1.2,1.52),lens=23,fstop=9,focus=(0,0.6,1.3)),dict(tower=(-0.74,0.41,2.9),door=(0.0,0.35,1.7),stairs=(1.45,0.75,0.95),rail=(0.92,0.8,1.3)),exposure=0.34)
def f_dumb(): view('dumbwaiter_full',(1280,960),C((0.12,-1.62,1.50),(0.44,0,1.36),lens=33,fstop=9,focus=(0.4,0,1.35)),dict(shutter=(0.40,0.03,1.72),shelf=(0.55,0.17,1.395),dish=(0.53,0.33,1.10),call=(0.91,-0.02,1.36),edge=(0.22,-0.03,0.985),frame=(0.062,-0.035,1.45)),exposure=0.28)

if __name__=='__main__': globals()[NAME]()
