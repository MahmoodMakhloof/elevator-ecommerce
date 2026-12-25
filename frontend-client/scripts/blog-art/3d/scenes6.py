import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from paths import *
from scenes5 import *; import scenes; from kit import _obj
from machine import *; import machine
scenes.name,scenes.q=(sys.argv+["",""])[-2:] if len(sys.argv)<3 else sys.argv[-2:]

# ------------------------------------------------ single parts, all lying on z=0 around the origin
def p_lock(mm):
    a=mm.alu; z=mat('zinc','#c3c6bf',1.0,0.34,var=0.08); box((0.205,0.062,0.004),(0,0,0.002),z,bevel=0.0008); box((0.120,0.050,0.040),(-0.025,0,0.024),mat('lkB','#22262b',0,0.38,coat=0.2),bevel=0.004); box((0.112,0.044,0.003),(-0.025,0,0.0455),a,bevel=0.001)
    for sx in (-1,1): cyl(0.0032,0.002,(-0.025+sx*0.050,0.016,0.0475),'Z',mm.steel,bevel=0,n=6); cyl(0.0032,0.002,(-0.025+sx*0.050,-0.016,0.0475),'Z',mm.steel,bevel=0,n=6)
    cyl(0.0085,0.070,(0.062,0,0.024),'X',mm.steel,bevel=0.0016,n=36); plate([(-0.012,-0.010),(0.066,-0.010),(0.074,-0.003),(0.074,0.010),(-0.012,0.012)],0.005,z,z=0.050); 
    with G() as g: cyl(0.0185,0.013,(0,0,0),'Z',mm.rubber,bevel=0.002,n=48); cyl(0.0075,0.015,(0,0,0),'Z',mm.steel,bevel=0.001,n=6)
    g.place((0.062,0.0,0.062))
    for sx in (-0.092,0.092):
        for sy in (-0.020,0.020): cyl(0.0042,0.0012,(sx,sy,0.0045),'Z',mm.dark,bevel=0,n=20)
def p_shoe(mm):
    c=mm.dsteel; box((0.150,0.085,0.010),(0,0,0.005),c,bevel=0.002); 
    for s in (-1,1): box((0.110,0.012,0.062),(0,s*0.028,0.040),c,bevel=0.003); plate([(-0.02,0),(0.02,0),(0.02,0.030)],0.005,c)
    l=mat('liner','#e8c11c',0,0.42); box((0.128,0.010,0.050),(0,0.0165,0.040),l,bevel=0.002); box((0.128,0.010,0.050),(0,-0.0165,0.040),l,bevel=0.002); box((0.128,0.026,0.012),(0,0,0.018),l,bevel=0.002)
    for sx in (-1,1): cyl(0.0068,0.006,(sx*0.060,0.030,0.013),'Z',mm.steel,bevel=0.0008,n=6); cyl(0.0068,0.006,(sx*0.060,-0.030,0.013),'Z',mm.steel,bevel=0.0008,n=6)
def p_coil(mm,r=0.105,n=7,rr=0.0062,m=None):
    random.seed(6); pts=[]; N=40
    for k in range(n*N+1):
        a=2*math.pi*k/N; lay=k/N; q=r+0.0125*math.sin(lay*2.1)+0.006*math.sin(a*2+lay); pts.append((q*math.cos(a),q*math.sin(a),0.008+0.0115*(lay%4)+0.002*math.sin(3*a+lay)))
    pts.append((pts[-1][0]+0.02,pts[-1][1]+0.05,0.007)); pts.append((pts[-1][0]+0.005,pts[-1][1]+0.06,0.007)); tube(pts,rr,m or mm.rope,res=5)
    for a in (0.5,2.6,4.7): lathe([(0.0225,-0.004),(0.0245,-0.004),(0.0245,0.004),(0.0225,0.004)],(r*math.cos(a),r*math.sin(a),0.024),'Z',mm.dark,n=30).rotation_euler=(R(90),0,a)
def p_roller(mm,r=0.034):
    lathe([(0.013,-0.010),(r-0.004,-0.010),(r,-0.007),(r-0.004,-0.0025),(r-0.004,0.0025),(r,0.007),(r-0.004,0.010),(0.013,0.010)],(0,0,0.011),'Z',mat('nyl','#e9e6da',0,0.4),n=72); lathe([(0.0055,-0.008),(0.0132,-0.008),(0.0132,0.008),(0.0055,0.008)],(0,0,0.011),'Z',mm.steel,n=48); lathe([(0.0080,-0.0083),(0.0112,-0.0083),(0.0112,0.0083),(0.0080,0.0083)],(0,0,0.011),'Z',mm.dark,n=48)
def p_battery(mm):
    k=mat('batB','#24282e',0,0.45,bump=0.05); box((0.151,0.065,0.094),(0,0,0.047),k,bevel=0.004); box((0.147,0.061,0.006),(0,0,0.095),mat('batT','#30353c',0,0.5),bevel=0.002)
    for s,c in ((-1,'#c22a22'),(1,'#1c1e22')): box((0.018,0.014,0.007),(s*0.058,0.016,0.0985),mat('bt'+c,c,0,0.4),bevel=0.0015); box((0.0065,0.0009,0.012),(s*0.058,0.016,0.107),mm.steel,bevel=0)
    decal(digits_tex('bat','12V 7Ah',(620,240),fg=(240,244,250),bg=(10,63,143),fs=120),(0.120,0.0465),(0,-0.0333,0.050),'Y-',rough=0.45,name='batL')
def p_button(mm,t='3',on=True):
    cyl(0.0255,0.004,(0,0,0.002),'Z',mm.steel,bevel=0.0008,n=60); cyl(0.0205,0.0085,(0,0,0.0062),'Z',mat('btnface','#cfd4da',1.0,0.25),bevel=0.0014,n=60); lathe([(0.0208,-0.002),(0.0236,-0.002),(0.0236,0.002),(0.0208,0.002)],(0,0,0.0062),'Z',mat('ring','#2f9bff',emit=9) if on else mm.alu,n=60); q=digits_tex('b'+t,t,(160,160),fg=(25,30,38),bg=(207,212,218),fs=100); decal(q,(0.026,0.026),(0,0,0.0108),'Z+',rough=0.3,name='pb'+t,metal=0.6)
def p_flat(mm,f,**k):
    """parts modelled on a wall (facing -Y) laid flat, facing up"""
    with G() as g: f(0,0,0,mm,**k)
    return g
def p_encoder(mm):
    lathe([(0,0),(0.0285,0),(0.029,0.002),(0.029,0.036),(0.026,0.040),(0,0.040)],(0,0,0),'Z',mat('enc','#2b3036',0.2,0.36,coat=0.2),n=72); cyl(0.0175,0.007,(0,0,0.0435),'Z',mm.alu,bevel=0.001,n=48); cyl(0.0042,0.016,(0,0,0.054),'Z',mm.steel,bevel=0.0006,n=28)
    for k in range(3): a=2.094*k; cyl(0.0022,0.0015,(0.022*math.cos(a),0.022*math.sin(a),0.0405),'Z',mm.steel,bevel=0,n=18)
    tube([(0.027,0,0.012),(0.050,0.004,0.010),(0.085,0.030,0.0042),(0.075,0.075,0.0042),(0.110,0.105,0.0042)],0.0032,mm.rubber,smooth=True,res=5)
def p_photo(mm):
    for s in (-1,1):
        with G() as g:
            cyl(0.0090,0.058,(0,0,0.0095),'X',mat('phB','#caa24a',1.0,0.28),bevel=0.0008,n=40)
            for k in range(14): lathe([(0.0090,-0.0006),(0.0096,0),(0.0090,0.0006)],(-0.020+k*0.0028,0,0.0095),'X',mat('phB','#caa24a',1.0,0.28),n=32)
            for q in (-0.006,0.010): cyl(0.0136,0.0042,(q,0,0.0125),'X',mm.steel,bevel=0.0007,n=6)
            cyl(0.0078,0.001,(0.0294,0,0.0095),'X',mat('phL','#5a1420',0,0.05,coat=1.0),bevel=0,n=32); tube([(-0.029,0,0.0095),(-0.050,0,0.0075),(-0.085,s*0.012,0.0034),(-0.120,-s*0.004,0.0034)],0.0026,mm.rubber,smooth=True,res=5)
        g.place((0,s*0.021,0),(0,0,R(s*4)))
def p_sheave(mm):
    machine.MM=mm
    with G() as g: sheave(0,0,0,0.125,0.060,4,mm.yellow,mm.dark,mm.steel)
    return g
def tag(mm,tex='pricetag',s=1.0,c='#ffffff'):
    plate([(-0.021*s,-0.034*s),(0.021*s,-0.034*s),(0.021*s,0.022*s),(0.012*s,0.033*s),(-0.012*s,0.033*s),(-0.021*s,0.022*s)],0.0008,mat('tg'+c,c,0,0.7),bevel=0); decal(TX(tex),(0.040*s,0.0605*s),(0,-0.0035*s,0.0009),'Z+',rough=0.7,name='tg'+tex); lathe([(0.0022*s,0.0004),(0.0042*s,0.0004),(0.0042*s,0.0014),(0.0022*s,0.0014)],(0,0.025*s,0),'Z',mat('brass','#c79a4a',1.0,0.24),n=24)
def studio(mm,c='#dfe5ec',z=0.0,size=5):
    f=mat('stu'+c,c,0,0.42,coat=0.12); box((size,size,0.05),(0,0,z-0.025),f,bevel=0)
def table_light(k=1.0):
    quiet(area((-0.75,-0.35,1.05),(0,0,0),0.75,15*k,'#fff4e6'),True); quiet(area((0.85,0.35,0.85),(0,0,0),0.6,7.5*k,'#e2ecff'),True); quiet(area((0.1,1.0,0.7),(0,0,0),0.6,5*k,'#ffffff'),True)

def spare_parts_prices():
    s,mm=start(hi=52); world('#f4f7fb','#cfd8e3',0.55); studio(mm,'#d5dde7')
    g=p_flat(mm,contactor); g.place((-0.30,0.105,0.0),(R(-90),0,R(8)),1.35)
    with G() as g: p_lock(mm)
    g.place((-0.09,0.135,0),(0,0,R(-6)))
    with G() as g: p_coil(mm,0.085)
    g.place((0.155,0.115,0))
    g=p_sheave(mm); g.place((0.385,0.075,0.031),(R(90),0,R(20)),0.92)
    with G() as g: mainboard(0,0,0,mm,display='01')
    g.place((-0.215,-0.115,0.004),(R(-90),0,R(4)),0.92)
    with G() as g: p_battery(mm)
    g.place((0.055,-0.080,0),(0,0,R(-14)))
    for i,(t,x,y) in enumerate((('1',0.205,-0.075),('2',0.272,-0.095),('3',0.232,-0.140))):
        with G() as g: p_button(mm,t,t=='2')
        g.place((x,y,0))
    with G() as g: p_shoe(mm)
    g.place((0.415,-0.135,0),(0,0,R(28)))
    with G() as g: p_encoder(mm)
    g.place((0.012,-0.205,0))
    with G() as g: p_roller(mm)
    g.place((0.115,-0.195,0)); 
    with G() as g: p_roller(mm)
    g.place((0.19,-0.215,0))
    with G() as g: p_photo(mm)
    g.place((0.34,-0.235,0),(0,0,R(10)))
    for x,y,a in ((-0.075,0.045,-16),(0.300,0.005,12)):
        with G() as g: tag(mm)
        g.place((x,y,0.0006),(0,0,R(a)),1.25)
    table_light(1.0); s.view_settings.exposure=0.15
    camera((0.03,-0.66,0.70),(0.045,-0.035,0.0),lens=37,fstop=11,focus=(0.03,-0.06,0.02)); done()

def spare_parts_types():
    s,mm=start(hi=52); world('#cfd8e4','#8b97a6',0.26); machine_room(mm,(),cabs=(-0.7,0.2),winx=2.0,yellow=False)
    z=-0.05; gearless(mm,-0.62,0.42,0.0)
    for o in list(bpy.data.objects):
        if o.name.startswith('rope'): bpy.data.objects.remove(o)
    # door panel with its hanger, leaning cabin panel, controller, rails, ropes, cop
    stl=imgmat('wSteel',TEX+'steel.webp',0.9,1.0,0.30); mm.steelb=stl
    with G() as g: cop(0,0,0,'Y-',mm,lit='3')
    g.place((0.62,0.50,0.66),(R(-9),0,R(-10)))
    box((0.34,0.32,0.03),(0.62,0.52,0.0),mm.dark,bevel=0.004)
    with G() as g: p_coil(mm,0.17,9,0.0075)
    g.place((0.12,-0.46,z))
    with G() as g: mainboard(0,0,0,mm,display='01')
    g.place((-0.20,-0.72,z+0.105),(R(-60),0,R(8)),1.15); box((0.24,0.05,0.10),(-0.205,-0.665,z+0.050),mm.dark,bevel=0.004,rot=(0,0,R(8)))
    with G() as g: p_shoe(mm)
    g.place((0.47,-0.53,z),(0,0,R(24)),1.35)
    with G() as g: p_lock(mm)
    g.place((0.31,-0.82,z),(0,0,R(-12)),1.35)
    with G() as g: contactor(0,0,0,mm)
    g.place((-0.485,-0.68,z+0.071),(0,0,R(22)),1.5)
    with G() as g: p_battery(mm)
    g.place((-0.74,-0.52,z),(0,0,R(16)),1.35)
    # two guide rails standing at the right
    for k,x in enumerate((1.02,1.16)):
        with G() as g: box((0.09,0.012,1.7),(0,0,0.85),mm.steel,bevel=0.002); box((0.014,0.055,1.7),(0,-0.030,0.85),mm.steel,bevel=0.002)
        g.place((x,0.62+0.05*k,z),(R(-7),0,R(-14)))
    with G() as g: box((0.62,0.03,1.9),(0,0,0.95),stl,bevel=0.004); box((0.62,0.05,0.09),(0,0.0,1.94),mm.dsteel,bevel=0.003)
    g.place((-1.42,0.95,z),(R(-7),0,R(14)))
    quiet(area((-2.0,-2.4,2.7),(0.0,0,0.3),1.6,125,'#fff2e2'),True); quiet(area((2.6,-1.6,2.3),(0.2,0,0.4),1.2,66,'#d9e6ff'),True); quiet(area((0.4,2.2,2.2),(0.0,0,0.5),1.0,42,'#e6f0ff'))
    camera((0.03,-2.72,1.14),(0.0,0.0,0.315),lens=35,fstop=5.6,focus=(0,-0.4,0.2)); done()

def magnifier(mm,r=0.060):
    lathe([(r,-0.0055),(r+0.0060,-0.0055),(r+0.0060,0.0055),(r,0.0055)],(0,0,0),'Z',mm.steel,n=96,bevel=0.001); prof=[(0,0.0060)]+[(r*k/12,0.0060*(1-(k/12)**2)) for k in range(1,13)]+[(r*k/12,-0.0060*(1-(k/12)**2)) for k in range(12,0,-1)]+[(0,-0.0060)]
    lathe(prof,(0,0,0),'Z',mat('lens','#ffffff',0,0.0,trans=1.0,ior=1.52),n=96); cyl(0.0068,0.030,(r+0.020,0,0),'X',mm.steel,bevel=0.001); lathe([(0,0),(0.0085,0),(0.0125,0.030),(0.0110,0.075),(0.0130,0.105),(0.009,0.118),(0,0.118)],(r+0.033,0,0),'X',mat('mgH','#1b1e22',0,0.3,coat=0.6),n=48)
def genuine_parts():
    s,mm=start(hi=60); world('#f4f7fb','#cfd8e3',0.45); box((3,3,0.05),(0,0,-0.025),imgmat('wb2',TX('oak'),0.9,0.0,0.36,coat=0.3,rot=R(90)),bevel=0)
    # the carton, with a hologram label
    c=mat('bxW','#f1f3f6',0,0.55,bump=0.05); box((0.150,0.120,0.115),(-0.115,0.085,0.0575),c,bevel=0.002,rot=(0,0,R(13))); 
    with G() as g: box((0.150,0.002,0.030),(0,-0.0605,0.096),mat('bxB','#0a3f8f',0,0.45),bevel=0); decal(TX('orig'),(0.070,0.042),(0.028,-0.0612,0.048),'Y-',rough=0.16,name='og',metal=0.35)
    g.place((-0.115,0.085,0),(0,0,R(13)))
    with G() as g: contactor(0,0,0,mm)
    g.place((0.092,0.075,0.0475*1.35),(0,0,R(-12)),1.35)
    with G() as g: contactor(0,0,0,mm,m=mat('ctFake','#cfc7b0',0,0.6,bump=0.25,bscale=140,var=0.18,vscale=30))
    g.place((0.222,0.060,0.0475*1.35),(0,0,R(-20)),1.35)
    with G() as g: magnifier(mm)
    g.place((0,0,0),(0,0,R(-50))); g.place((-0.078,-0.068,0.078),(R(62),R(0),R(12)))
    quiet(area((-0.55,-0.45,0.85),(0,0,0.05),0.5,9.5,'#fff4e6'),True); quiet(area((0.7,0.15,0.6),(0,0,0.05),0.45,4.2,'#e2ecff'),True); quiet(area((0.0,0.8,0.5),(0,0,0.05),0.5,3,'#ffffff'),True)
    s.view_settings.exposure=0.2; camera((-0.02,-0.62,0.300),(0.030,0.02,0.062),lens=42,fstop=6.3,focus=(-0.02,0.0,0.06)); done()

def rope3(p0,p1,rad,m,strands=8,wires=13,lay=0.105,core=None,fray=0,rust=None,seed=1,up=(0,0,1)):
    """a real stranded rope between two points"""
    random.seed(seed); A,B=Vector(p0),Vector(p1); d=(B-A); L=d.length; d.normalize(); u=d.cross(Vector(up)).normalized(); v=d.cross(u); n=int(L/0.0016)
    rs=rad*0.352; rc=rad-rs*0.98; sn=math.sin(math.pi/(wires-1)); rw=rs*sn/(1+sn); tube([tuple(A),tuple(B)],rc,mat('ropeCore','#3a342c',0.2,0.8),res=6)
    for i in range(strands):
        for w in range(wires):
            pts=[]
            cut=random.uniform(0.35,0.62)*n if (fray and random.random()<fray) else None
            for k in range(n+1):
                if cut and abs(k-cut)<random.choice((3,5,7)): 
                    if len(pts)>3: end(pts,m if not rust else random.choice((m,rust)),rw,d,A,u,v,rad)
                    pts=[]; continue
                t=k/n*L; a=2*math.pi*(i/strands+t/lay); b=2*math.pi*(w/(wires-1))-2*math.pi*t/(lay*0.42) if w<wires-1 else 0; r2=(rs-rw) if w<wires-1 else 0
                c=A+d*t+u*(rc*math.cos(a))+v*(rc*math.sin(a)); ra=(u*math.cos(a)+v*math.sin(a)); ta=d.cross(ra); pts.append(tuple(c+ra*(r2*math.cos(b))+ta*(r2*math.sin(b))))
            if len(pts)>3: tube(pts,rw*1.06,m if not rust or random.random()<0.50 else rust,res=2)
def end(pts,m,rw,d,A,u,v,rad):
    """a broken wire springs away from the rope"""
    e=Vector(pts[-1]); rel=e-A; ax=A+d*rel.dot(d); o=(e-ax).normalized(); k1=0.6+1.1*random.random(); q=[e+o*rad*0.10*k1+d*0.0016,e+o*rad*0.32*k1+d*0.0036,e+o*rad*0.60*k1+d*0.0056,e+o*rad*0.86*k1+d*(0.0068+0.002*random.random())]; tube(pts+[tuple(x) for x in q],rw*1.06,m,res=2)
def when_to_replace():
    s,mm=start(hi=48); world('#e7edf4','#a9b4c2',0.30); studio(mm,'#4a5563')
    cl=mat('rwN','#c9ced4',1.0,0.26); wn=mat('rwW','#8f8a82',0.9,0.42,bump=0.3,bscale=900); ru=mat('rwR','#6e4023',0.45,0.62,bump=0.35,bscale=900,var=0.16,vscale=120)
    rope3((-0.135,0.040,0.0130),(0.135,0.026,0.0130),0.0130,cl,seed=2); rope3((-0.135,-0.020,0.0130),(0.135,-0.036,0.0130),0.0122,wn,fray=0.24,rust=ru,seed=9)
    # steel rule for scale
    from PIL import Image,ImageDraw,ImageFont
    im=Image.new('RGB',(3000,260),(205,210,215)); dd=ImageDraw.Draw(im); f=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',62)
    for k in range(0,301):
        x=k*10; h=110 if k%10==0 else (78 if k%5==0 else 50); dd.line([(x,0),(x,h)],fill=(24,28,34),width=3)
        if k%10==0 and k: dd.text((x,128),str(k//10),font=f,fill=(24,28,34),anchor='mt')
    p=HERE+'/tex_rule.png'; im.save(p)
    with G() as g: box((0.300,0.026,0.0010),(0,0,0.0005),mm.steel,bevel=0.0002); decal(p,(0.300,0.026),(0,0,0.0011),'Z+',rough=0.32,metal=0.75,name='rule')
    g.place((0.0,-0.075,0),(0,0,R(-2)))
    quiet(area((-0.25,-0.18,0.36),(0,0,0.01),0.22,1.7,'#fff4e6'),True); quiet(area((0.30,0.14,0.26),(0,0,0.01),0.18,0.9,'#dfeaff'),True)
    s.view_settings.exposure=0.35; camera((-0.012,-0.205,0.158),(0.0,-0.006,0.0065),lens=45,fstop=9,focus=(0,-0.02,0.018)); done()

def rack(mm,x0,x1,y,zs,d=0.62,h=2.6):
    up=mat('rkB','#1c4f93',0,0.4,coat=0.3); be=mat('rkO','#d9731a',0,0.4,coat=0.3)
    for x in (x0,x1):
        for q in (0,d): box((0.06,0.05,h),(x,y+q,h/2),up,bevel=0.004)
        for k in range(5): tube([(x,y,0.25+k*0.46),(x,y+d,0.48+k*0.46)],0.010,up)
    for z in zs:
        for q in (0,d): box((x1-x0,0.045,0.085),((x0+x1)/2,y+q,z-0.045),be,bevel=0.003)
        box((x1-x0,d-0.02,0.018),((x0+x1)/2,y+d/2,z+0.004),mm.steel,bevel=0.001)
def brands():
    s,mm=start(hi=52); world('#dfe5ea','#9aa0a5',0.22); wl=mat('indW2','#d9dbd9',0,0.85,bump=0.3,bscale=30,var=0.08,vscale=1.6); fl=mat('indF','#7f8486',0,0.38,coat=0.25,bump=0.3,bscale=22,var=0.16,vscale=1.8)
    box((10,8,0.1),(0,-1.0,-0.05),fl,bevel=0); box((10,0.1,4),(0,1.05,2),wl,bevel=0); zs=(0.32,1.02,1.72); rack(mm,-1.98,1.98,0.10,zs); f=0.10
    random.seed(12); labs=('boxA','boxB','boxC','boxD')
    def row(z,items):
        for (x,w,h,l,a,c) in items: carton(mm,w,0.44,h,(x,f+0.27,z+0.014),a,l,c)
    A,B,C='#b98d5c','#a97e50','#c39a6a'
    row(zs[0],((-1.72,0.52,0.36,'boxD',2,A),(-1.16,0.50,0.36,'boxD',-1,B),(1.72,0.52,0.40,'boxB',-2,A),(1.18,0.46,0.34,'boxB',3,C)))
    row(zs[1],((-1.74,0.44,0.30,'boxA',-2,C),(-1.27,0.42,0.30,'boxA',2,A),(-1.50,0.40,0.24,'boxA',5,B),(1.60,0.46,0.34,'boxC',2,A)))
    row(zs[2],((-1.66,0.56,0.38,None,3,B),(-0.42,0.46,0.34,'boxC',-3,A),(0.42,0.52,0.40,'boxD',2,C),(1.02,0.44,0.30,None,-2,B),(1.66,0.50,0.36,'boxA',2,A)))
    # real parts on the open shelves
    z=zs[1]+0.014; g=p_sheave(mm); g.place((-0.62,f+0.20,z+0.125*1.25),(0,0,R(-14)),1.25)
    for k in range(4):
        with G() as g: contactor(0,0,0,mm)
        g.place((-0.18+k*0.115,f+0.14,z+0.0475*1.6),(0,0,R(4-3*k)),1.6)
    with G() as g: inverter(0,0,0,mm)
    g.place((0.50,f+0.26,z+0.152),(0,0,R(-6)),1.2)
    with G() as g: inverter(0,0,0,mm,w=0.12,h=0.20,d=0.13)
    g.place((0.76,f+0.24,z+0.122),(0,0,R(4)),1.2)
    with G() as g: p_battery(mm)
    g.place((1.10,f+0.16,z),(0,0,R(-8)),1.3)
    z=zs[0]+0.014
    with G() as g: motor(-0.22,0.22,0,0,0.115,mm.blue,mm)
    g.place((-0.42,f+0.25,z+0.125))
    with G() as g: p_coil(mm,0.17,9,0.0085)
    g.place((0.18,f+0.27,z))
    with G() as g: p_coil(mm,0.15,8,0.0075)
    g.place((0.62,f+0.27,z))
    quiet(area((-1.6,-2.6,2.9),(0,0.3,1.0),1.8,150,'#fff2e0'),True); quiet(area((2.3,-2.2,2.5),(0.2,0.3,1.0),1.3,75,'#dfe9ff'),True)
    camera((-0.34,-2.75,1.40),(0.05,0.3,1.06),lens=29,fstop=5,focus=(0.0,0.2,1.1)); done()

if __name__=='__main__': globals()[scenes.name]()
