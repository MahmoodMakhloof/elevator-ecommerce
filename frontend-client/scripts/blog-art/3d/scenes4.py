import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from paths import *
from scenes3 import *; import scenes; from kit import _obj
scenes.name,scenes.q=(sys.argv+["",""])[-2:] if len(sys.argv)<3 else sys.argv[-2:]

def pallet(mm,x,y,z=0,w=1.2,d=0.8,ang=0):
    p=imgmat('palW',TX('pallet'),0.9,0.0,0.75)
    with G() as g:
        for k in range(7): box((w,0.09,0.018),(0,-d/2+0.045+k*(d-0.09)/6,0.135),p,bevel=0.002,seg=1)
        for sx in (-1,0,1):
            for sy in (-1,0,1): box((0.10,0.09,0.085),(sx*(w/2-0.05),sy*(d/2-0.045),0.0605),p,bevel=0.002,seg=1)
            box((0.10,d,0.018),(sx*(w/2-0.05),0,0.112),p,bevel=0.002,seg=1); box((0.10,d,0.018),(sx*(w/2-0.05),0,0.009),p,bevel=0.002,seg=1)
    g.place((x,y,z),(0,0,R(ang))); return 0.144+z
def carton(mm,w,d,h,loc,ang=0,label=None,shade='#b98d5c'):
    c=mat('cart'+shade,shade,0,0.85,bump=0.12,bscale=160,var=0.05,vscale=3); tp=mat('ptape','#c9a877',0,0.25,coat=0.5)
    with G() as g:
        box((w,d,h),(0,0,h/2),c,bevel=0.004); box((0.05,d+0.001,0.0012),(0,0,h+0.0003),tp,bevel=0); box((0.05,0.0012,h*0.24),(0,-d/2-0.0004,h*0.88),tp,bevel=0); box((w-0.004,0.0015,0.0015),(0,0,h+0.0006),mm.rubber,bevel=0) if False else None
        if label: decal(TX(label),(min(w*0.60,0.30),min(w*0.60,0.30)*440/700),(0.0,-d/2-0.0012,h*0.46),'Y-',rough=0.7,name='lb'+label)
    g.place(loc,(0,0,R(ang))); return g
def brick_tex():
    from PIL import Image,ImageDraw,ImageFilter
    import numpy as np
    random.seed(5); W,H=1600,1200; im=Image.new('RGB',(W,H),(176,168,156)); d=ImageDraw.Draw(im); bw,bh=160,60
    for r in range(H//bh+1):
        for c in range(-1,W//bw+1):
            x=c*bw+(bw//2 if r%2 else 0); y=r*bh; k=random.uniform(-20,18); q=(int(158+k),int(92+k*0.7),int(70+k*0.6)); d.rounded_rectangle([x+5,y+5,x+bw-5,y+bh-5],5,fill=q)
    a=np.asarray(im).astype('int16')+np.random.default_rng(3).integers(-11,11,(H,W,1)); im=Image.fromarray(a.clip(0,255).astype('uint8')).filter(ImageFilter.GaussianBlur(0.8)); p=HERE+'/tex_brick.png'; im.save(p); return p

def used_elevator():
    s,mm=start(hi=52); world('#d9dde0','#8d8b86',0.18); br=imgmat('brickW',brick_tex(),0.55,0.0,0.9); fl=mat('wfloor','#8b8880',0,0.55,coat=0.12,bump=0.45,bscale=18,var=0.2,vscale=1.8)
    box((11,8,0.2),(0,1.0,-0.10),fl,bevel=0); box((11,0.2,4.2),(0,2.9,2.1),br,bevel=0); box((0.2,8,4.2),(-4.4,1.0,2.1),br,bevel=0)
    old=mat('oldpaint','#4c6b58',0.25,0.55,bump=0.6,bscale=38,var=0.26,vscale=6)
    z=pallet(mm,0,0,0,w=1.75,d=0.9,ang=0)
    # an old machine: same model, tired paint, rusty sheave
    ye,na,st,rp,dk=mm.yellow,mm.navy,mm.steel,mm.rope,mm.dsteel
    mm.yellow=mat('oldY','#9a7a3a',0.3,0.6,bump=0.6,bscale=30,var=0.28,vscale=7); mm.navy=mat('oldN','#39434a',0.4,0.6,bump=0.5,bscale=30,var=0.24,vscale=6); mm.steel=mat('oldS','#8d7a67',0.85,0.5,bump=0.4,bscale=60,var=0.24,vscale=10); mm.dsteel=mat('oldD','#6a5543',0.7,0.6,bump=0.4,bscale=60,var=0.2,vscale=10)
    n0=set(bpy.data.objects); geared(mm,-0.05,0.10,z+0.03,paint=old)
    for o in set(bpy.data.objects)-n0:
        if o.name.startswith('rope'): bpy.data.objects.remove(o)
    mm.yellow,mm.navy,mm.steel,mm.rope,mm.dsteel=ye,na,st,rp,dk
    # hanging tag
    with G() as g:
        plate([(-0.075,-0.13),(0.075,-0.13),(0.075,0.085),(0.045,0.125),(-0.045,0.125),(-0.075,0.085)],0.0016,mat('tagE','#d9a93e',0,0.7),bevel=0); decal(TX('usedtag'),(0.146,0.230),(0,-0.0125,0.00175),'Z+',rough=0.7,name='utag'); lathe([(0.006,0.0010),(0.012,0.0010),(0.012,0.0028),(0.006,0.0028)],(0,0.098,0),'Z',mm.steel,n=28)
    g.place((0.36,-0.215,z+0.560),(R(84),R(3),0)); tube([(0.355,-0.225,z+0.655),(0.36,-0.20,z+0.73),(0.40,-0.12,z+0.86)],0.0016,mat('string','#cbb68b',0,0.8),smooth=True)
    # doors leaning on the wall, another pallet with boxes
    sm=imgmat('wSteel',TEX+'steel.webp',0.9,1.0,0.36)
    for k in range(3): box((0.62,0.035,2.1),(-2.35+k*0.20,2.60-k*0.06,1.04),sm,bevel=0.004,rot=(R(-6-k*1.2),0,0))
    zz=pallet(mm,2.15,1.35,0,ang=8); carton(mm,0.55,0.45,0.42,(1.92,1.32,zz),8,'boxA'); carton(mm,0.50,0.45,0.36,(2.45,1.40,zz),5,'boxB','#a97e50'); carton(mm,0.48,0.42,0.34,(2.05,1.36,zz+0.42),15,'boxC')
    L=mat('sky','#e9f2ff',emit=5.0); box((1.7,0.02,0.8),(1.0,2.79,2.75),L,bevel=0)
    for q in (-0.85,-0.28,0.28,0.85): box((0.045,0.06,0.85),(1.0+q,2.77,2.75),mm.dark,bevel=0.002)
    quiet(area((-1.8,-2.4,2.9),(0.1,0,0.5),1.8,170,'#ffedd6'),True); quiet(area((2.8,-1.4,2.4),(0.2,0,0.5),1.3,80,'#dbe7ff'),True); quiet(area((1.0,2.2,2.7),(0.3,0,0.5),1.4,60,'#e6f0ff'))
    camera((-0.85,-2.65,1.32),(0.22,0.15,0.66),lens=31,fstop=3.6,focus=(0.1,-0.25,0.7)); done()

def pallet_jack(mm):
    m=mat('jackR','#c8321f',0,0.35,coat=0.4,bump=0.05)
    for s in (-1,1): box((0.15,1.12,0.05),(s*0.20,-0.56,0.095),m,bevel=0.008); cyl(0.040,0.08,(s*0.20,-1.02,0.040),'X',mm.rubber,bevel=0.004)
    box((0.55,0.16,0.10),(0,0.06,0.11),m,bevel=0.01); box((0.24,0.16,0.42),(0,0.10,0.33),m,bevel=0.016); cyl(0.045,0.20,(0,0.17,0.40),'Z',mm.steel,bevel=0.004)
    for s in (-1,1): cyl(0.092,0.055,(s*0.045,0.20,0.092),'X',mm.rubber,bevel=0.008); cyl(0.05,0.057,(s*0.045,0.20,0.092),'X',mm.yellow,bevel=0.004)
    tube([(0,0.18,0.42),(0,0.42,1.10)],0.018,m); tube([(0,0.42,1.10),(-0.16,0.455,1.20),(-0.16,0.485,1.285),(0.16,0.485,1.285),(0.16,0.455,1.20),(0,0.42,1.10)],0.014,mm.dark); box((0.035,0.012,0.10),(0.03,0.445,1.19),mm.steel,bevel=0.003,rot=(R(-20),0,0))
def checker():
    from PIL import Image,ImageDraw,ImageFilter
    im=Image.new('RGB',(800,800),(150,154,158)); d=ImageDraw.Draw(im)
    for i in range(20):
        for j in range(20):
            x,y=i*40+20,j*40+20; a=(i+j)%2; dx,dy=(13,5) if a else (5,13); d.ellipse([x-dx,y-dy,x+dx,y+dy],fill=(205,209,213)); d.arc([x-dx,y-dy,x+dx,y+dy],20,200,fill=(96,100,104),width=2)
    p=HERE+'/tex_checker.png'; im.filter(ImageFilter.GaussianBlur(0.6)).save(p); return p
def freight_car_lifts():
    s,mm=start(hi=52); world('#dfe5ea','#9aa0a5',0.22); wl=mat('indW','#cfd2d2',0,0.85,bump=0.3,bscale=30,var=0.08,vscale=1.6); low=mat('indL','#d29b1a',0,0.6,coat=0.2,bump=0.2,bscale=40,var=0.08,vscale=2); fl=mat('indF','#7f8486',0,0.38,coat=0.25,bump=0.3,bscale=22,var=0.16,vscale=1.8)
    box((12,8,0.2),(0,-2.6,-0.10),fl,bevel=0); W,H=2.5,2.5; T=0.3
    for sx in (-1,1): box((4,T,4.2),(sx*(W/2+0.12+2),0,2.1),wl,bevel=0); box((4,T+0.01,1.0),(sx*(W/2+0.12+2),0,0.5),low,bevel=0)
    box((W+0.24,T,4.2-H-0.12),(0,0,(4.2+H+0.12)/2),wl,bevel=0)
    fr=mm.dsteel
    for sx in (-1,1): box((0.12,T+0.05,H+0.12),(sx*(W/2+0.06),-0.01,(H+0.12)/2),fr,bevel=0.006)
    box((W,T+0.05,0.12),(0,-0.01,H+0.06),fr,bevel=0.006)
    # hazard stripes on the jambs
    hz=mat('hzY','#e8b51c',0,0.5); 
    for sx in (-1,1):
        for k in range(9): box((0.125,0.003,0.075),(sx*(W/2+0.06),-0.1775,0.18+k*0.16),hz,bevel=0,rot=(0,R(32*sx),0)) if False else box((0.121,0.003,0.08),(sx*(W/2+0.06),-0.1775,0.10+k*0.16),hz if k%1==0 else mm.rubber,bevel=0)
    # car: big, checker plate floor, steel walls with bumper rails
    D=2.7; stl=imgmat('wSteel',TEX+'steel.webp',0.9,1.0,0.36); ck=imgmat('chk',checker(),0.62,0.85,0.40); box((W+0.1,D,0.05),(0,0.15+D/2,-0.028),ck,bevel=0)
    for sx in (-1,1):
        for k in range(4): box((0.03,D/4-0.006,H),(sx*(W/2+0.02),0.15+D/4*(k+0.5),H/2),stl,bevel=0.002)
        for z in (0.35,0.80): box((0.035,D-0.1,0.13),(sx*(W/2-0.015),0.15+D/2,z),imgmat('palW',TX('pallet'),0.9,0.0,0.7),bevel=0.004)
    for k in range(4): box((W/4-0.006,0.03,H),(-W/2+W/4*(k+0.5),0.15+D,H/2),stl,bevel=0.002)
    for z in (0.35,0.80): box((W-0.06,0.035,0.13),(0,0.15+D-0.035,z),imgmat('palW',TX('pallet'),0.9,0.0,0.7),bevel=0.004)
    box((W+0.1,D,0.03),(0,0.15+D/2,H+0.02),mm.white,bevel=0)
    for x in (-0.6,0.6): box((0.12,1.8,0.03),(x,0.15+D/2,H-0.01),mat('frL','#f4f8ff',emit=11),bevel=0)
    quiet(area((0,0.15+D/2,H-0.05),(0,1.5,0),1.6,85,'#f1f6ff')); box((W,0.12,0.012),(0,0.02,0.002),mm.alu,bevel=0.001)
    # telescopic doors stacked at the left
    for k in range(3): box((0.06,0.035,H),(-W/2+0.03+k*0.05,0.04+k*0.045,H/2),stl,bevel=0.003)
    # load: pallet with cartons on a pallet jack, entering
    with G() as g: pallet_jack(mm)
    g.place((0.30,-1.05,0),(0,0,R(186)))
    n0=set(bpy.data.objects); z=pallet(mm,0,0,0.06,w=0.80,d=1.2)
    k=0
    for (x,y,w,d,h,l) in ((-0.20,-0.30,0.38,0.56,0.40,'boxA'),(0.20,-0.30,0.38,0.56,0.40,'boxD'),(-0.20,0.30,0.38,0.56,0.40,None),(0.20,0.30,0.38,0.56,0.40,None)): carton(mm,w,d,h,(x,y,z),0,l,('#b98d5c','#a97e50')[k%2]); k+=1
    carton(mm,0.50,0.52,0.34,(-0.10,-0.28,z+0.40),3,'boxB'); carton(mm,0.40,0.50,0.30,(0.08,0.28,z+0.40),-4,None,'#a97e50')
    T=Matrix.Translation((0.37,-0.38,0))@Matrix.Rotation(R(6),4,'Z')
    for o in set(bpy.data.objects)-n0: o.matrix_world=T@o.matrix_basis
    decal(TX('load'),(0.46,0.266),(W/2+0.62,-0.153,1.72),'Y-',rough=0.5,name='loadS'); box((0.13,0.016,0.32),(W/2+0.52,-0.158,1.18),mm.steel,bevel=0.004)
    for i,c in enumerate(('#2fbf6b','#d6322a')): cyl(0.026,0.02,(W/2+0.52,-0.172,1.24-i*0.11),'Y',mat('ib'+c,c,0,0.35,emit=1.2 if i==0 else 0.1),bevel=0.002,n=36)
    quiet(area((-2.4,-3.6,3.2),(0.2,0,0.8),2.2,190,'#fff2e0'),True); quiet(area((3.0,-3.0,2.8),(0.3,0,0.8),1.5,80,'#dfe9ff'),True)
    camera((-1.75,-3.95,1.55),(0.22,0,1.10),lens=26,fstop=6,focus=(0.2,-0.6,0.8)); done()

def workbench(mm,z=0.0,tex='pallet',w=2.4,d=1.4): box((w,d,0.05),(0,0,z-0.025),imgmat('wb',TX(tex),0.8,0.0,0.5,coat=0.2,rot=R(90)),bevel=0.004)
def jug(mm,tex='oil',c='#1f4f94'):
    m=mat('jug'+c,c,0,0.38,coat=0.25,bump=0.04); box((0.20,0.115,0.25),(0,0,0.125),m,bevel=0.026,seg=6); box((0.13,0.10,0.05),(-0.025,0,0.265),m,bevel=0.020,seg=5)
    cyl(0.026,0.040,(0.065,0,0.268),'Z',m,bevel=0.003); cyl(0.0295,0.030,(0.065,0,0.297),'Z',mat('cap','#e0a313',0,0.4),bevel=0.004,n=36); tube([(0.030,0,0.255),(0.024,0,0.318),(-0.020,0,0.332),(-0.078,0,0.318),(-0.090,0,0.245)],0.0135,m,smooth=True)
    decal(TX(tex),(0.145,0.178),(0,-0.0583,0.125),'Y-',rough=0.45,name='jl'+tex)
def rag(mm,loc,c='#b9402e',s=0.16,seed=2):
    random.seed(seed); bm=bmesh.new(); n=18; V=[]
    for i in range(n+1):
        for j in range(n+1):
            u,v=i/n-0.5,j/n-0.5; V.append(bm.verts.new((u*2*s*(1-0.25*abs(v)),v*2*s*(1-0.3*abs(u)),0.006+0.018*abs(math.sin(u*9+1.2*math.sin(v*7)))*(1-abs(u))+0.014*abs(math.sin(v*11+2*u)))))
    for i in range(n):
        for j in range(n): a=i*(n+1)+j; bm.faces.new((V[a],V[a+n+1],V[a+n+2],V[a+1]))
    o=_obj('rag',bm,mat('rag'+c,c,0,0.95,bump=0.5,bscale=500)); o.location=loc; so=o.modifiers.new('s','SOLIDIFY'); so.thickness=0.002; su=o.modifiers.new('u','SUBSURF'); su.levels=su.render_levels=1; return o

def machine_oil():
    s,mm=start(hi=56); world('#cfd8e4','#8b97a6',0.18); geared(mm,0.25,0,0); machine_room(mm,[(-0.24,-0.33,0.11,0.19),(0.34,-0.33,0.11,0.19)],cabs=(0.6,1.5),winx=-1.0)
    # the owner's side of the gearbox: hide the sheave so the oil glass is in view
    for o in list(bpy.data.objects):
        if (o.name.split('.')[0] in ('rim','hole','hub','rope','shaft','outshaft')) or (o.name.startswith('web') and o.location.y<-0.25) or (o.name.startswith('bolt') and o.location.y<-0.25): bpy.data.objects.remove(o)
    gx=0.05; cyl(0.052,0.10,(gx,-0.185,0.42),'Y',mm.steel,bevel=0.003); box((0.014,0.09,0.012),(gx,-0.19,0.474),mm.dsteel,bevel=0.001)
    # bigger oil glass on the case
    cyl(0.030,0.014,(gx-0.115,-0.130,0.262),'Y',mm.steel,bevel=0.003,n=48); cyl(0.022,0.016,(gx-0.115,-0.131,0.262),'Y',mat('oil2','#d58a12',0,0.06,coat=1.0,emit=0.25),bevel=0.002,n=48)
    with G() as g: jug(mm)
    g.place((-0.46,-0.33,-0.05),(0,0,R(-16)))
    with G() as g:
        t=mat('tin','#c9ced4',1.0,0.24,var=0.06); lathe([(0,0),(0.055,0),(0.055,0.075),(0.020,0.108),(0.011,0.115),(0,0.115)],(0,0,0),'Z',t); tube([(0,0,0.11),(0.01,0,0.16),(0.07,0,0.235),(0.145,0,0.270)],0.0048,t,smooth=True); tube([(-0.05,0,0.02),(-0.105,0,0.035),(-0.105,0,0.088),(-0.045,0,0.082)],0.0055,t,smooth=True)
    g.place((-0.16,-0.52,-0.05),(0,0,R(40)))
    quiet(area((-1.7,-2.0,2.2),(0.0,0,0.2),1.3,85,'#fff2e2'),True); quiet(area((1.9,-1.4,1.9),(0.1,0,0.3),1.0,40,'#d9e6ff'),True); quiet(area((-0.5,-1.0,0.9),(-0.1,-0.1,0.25),0.4,6,'#fff4e6'),True)
    camera((-0.66,-1.72,0.72),(-0.085,-0.16,0.185),lens=36,fstop=3.6,focus=(-0.12,-0.2,0.24)); done()

def maintenance():
    s,mm=start(hi=52); world('#cfd8e4','#8b97a6',0.18); geared(mm,0.45,0.55,0); machine_room(mm,[(-0.04,0.22,0.11,0.19),(0.54,0.22,0.11,0.19)],cabs=(0.7,1.6),winx=-0.9,yellow=False)
    tb=mat('tbR','#b3261e',0,0.32,coat=0.5,bump=0.05)
    with G() as g:
        box((0.46,0.22,0.012),(0,0,0.006),tb,bevel=0.002)
        for s_ in (-1,1): box((0.46,0.010,0.17),(0,s_*0.105,0.085),tb,bevel=0.003); box((0.010,0.22,0.17),(s_*0.225,0,0.085),tb,bevel=0.003)
        box((0.45,0.21,0.004),(0,0,0.105),mm.dark,bevel=0); tube([(-0.225,0,0.15),(-0.225,0,0.265),(0.225,0,0.265),(0.225,0,0.15)],0.0085,mm.steel)
        cyl(0.014,0.30,(0,0,0.265),'X',mm.rubber,bevel=0.003)
    g.place((-0.60,-0.42,-0.05),(0,0,R(14)))
    for k,(c,dy) in enumerate((('#c22a22',-0.055),('#1f57c4',-0.018),('#e8b51c',0.020))):
        with G() as g: screwdriver(mm,c,0.12)
        g.place((-0.77+k*0.02,-0.46+dy,0.085),(0,R(-10),R(14)))
    for k in range(3):
        with G() as g: spanner(mm,0.20+0.02*k)
        g.place((-0.66+0.03*k,-0.395+0.03*k,0.070+0.006*k),(0,R(-6),R(10+6*k)))
    with G() as g: multimeter(mm)
    g.place((-0.02,-0.62,-0.05),(0,0,R(-14)))
    with G() as g: clipboard(mm,'maint')
    g.place((-0.30,-0.80,-0.05),(0,0,R(10)))
    with G() as g: spanner(mm,0.24)
    g.place((0.20,-0.90,-0.05),(0,0,R(150)))
    quiet(area((-1.9,-2.4,2.5),(0.0,0,0.2),1.5,110,'#fff2e2'),True); quiet(area((2.4,-1.6,2.2),(0.2,0,0.4),1.2,58,'#d9e6ff'),True)
    camera((-0.55,-2.42,1.16),(0.02,-0.12,0.16),lens=33,fstop=4.0,focus=(-0.2,-0.6,0.05)); done()

def fault_codes():
    s,mm=start(hi=52); world('#d6dde6','#9aa5b2',0.30); cabinet(mm,display='E4',inv='E.OC')
    box((6,0.05,4),(0,0.06,1.5),mat('wallc','#8b97a3',0,0.8,bump=0.2,bscale=50),bevel=0)
    quiet(area((-0.9,-1.5,2.4),(0,0,1.3),0.9,28,'#fff3e4')); quiet(area((1.2,-1.2,1.7),(0,0,1.3),0.8,15,'#dbe8ff')); 
    # two probes on the terminal strip under the card
    for x,z,c in ((-0.115,1.462,'#c22a22'),(-0.062,1.462,'#1c1e22')):
        m=mat('ld'+c,c,0,0.42,coat=0.2); a=Vector((x,-0.040,z)); d=Vector((0.10 if c=='#1c1e22' else -0.02,-0.52,0.42)).normalized()
        tube([a,a+d*0.022],0.0011,mm.steel); tube([a+d*0.020,a+d*0.030],0.0026,m); tube([a+d*0.028,a+d*0.034],0.0070,m); tube([a+d*0.034,a+d*0.135],0.0048,m); tube([a+d*0.135,a+d*0.20+Vector((0,0,-0.01)),a+d*0.26+Vector((0.02,0,-0.12)),a+d*0.30+Vector((0.05,0,-0.45))],0.0021,m,smooth=True)
    camera((0.075,-0.68,1.655),(-0.075,-0.03,1.548),lens=43,fstop=3.2,focus=(-0.10,-0.03,1.60)); done()

if __name__=='__main__': globals()[scenes.name]()
