import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from paths import *
from scenes6 import *; import scenes, machine; from kit import _obj
F0=2.9; PIT=1.25
def spring(x,y,z,h,r,m,turns=7,rr=0.013): tube([(x+r*math.cos(2*math.pi*t),y+r*math.sin(2*math.pi*t),z+h*t/turns) for t in [turns*i/(turns*24) for i in range(turns*24+1)]],rr,m,res=5)
def trail(mm,x,y,z0,z1,face='x-',s=1.0,m=None):
    """T guide rail; the blade points to `face`"""
    m=m or mm.steel; b,t,h=0.089*s,0.012*s,0.062*s
    if face[0]=='x': q=1 if face[1]=='+' else -1; box((t,b,z1-z0),(x,y,(z0+z1)/2),m,bevel=0); box((h,t*1.3,z1-z0),(x+q*h/2,y,(z0+z1)/2),m,bevel=0)
    else: q=1 if face[1]=='+' else -1; box((b,t,z1-z0),(x,y,(z0+z1)/2),m,bevel=0); box((t*1.3,h,z1-z0),(x,y+q*h/2,(z0+z1)/2),m,bevel=0)
def governor(mm,x,y,z,s=1.0):
    with G() as g:
        machine.MM=mm; box((0.24,0.16,0.012),(0,0,0.006),mm.navy,bevel=0.002)
        for q in (-1,1): plate([(-0.085,0),(0.085,0),(0.035,0.25),(-0.035,0.25)],0.010,mm.navy); bpy.context.view_layer.update()
        a=[o for o in bpy.context.collection.objects if o.name.startswith('plate')][-2:]
        for o,q in zip(a,(-1,1)): o.rotation_euler=(R(90),0,0); o.location=(0,q*0.055+0.005,0.012)
        lathe([(0.018,-0.012),(0.128,-0.012),(0.128,-0.008),(0.118,-0.003),(0.118,0.003),(0.128,0.008),(0.128,0.012),(0.018,0.012)],(0,0,0.20),'Y',mm.red,n=96); cyl(0.013,0.15,(0,0,0.20),'Y',mm.steel,bevel=0.001,n=28)
        for k in range(5): a_=2*math.pi*k/5; cyl(0.021,0.026,(0.075*math.cos(a_),0,0.20+0.075*math.sin(a_)),'Y',mm.dark,bevel=0.002,n=32)
        box((0.050,0.060,0.036),(0.120,0,0.050),mat('swY','#e8b51c',0,0.4),bevel=0.004); tube([(0.120,0,0.068),(0.105,0,0.098)],0.004,mm.steel)
    g.place((x,y,z),(0,0,0),s); return g
def tower(mm,X=0,n=2,kind='mr',level=1,stage=9,W=1.95,D=1.90,landing_=1.45,mroom=True,concrete='#b9bcbd'):
    """a lift shaft with its front wall taken away. z=0 is the lowest floor"""
    H=n*F0+(1.25 if kind!='hyd' else 0.9); c=mat('conc'+concrete,concrete,0,0.86,bump=0.45,bscale=14,var=0.10,vscale=1.3); ct=mat('cutF','#3c4653',0,0.7); fl=imgmat('towF',TX('oak'),0.6,0.0,0.4,coat=0.2); wl=mat('towW','#eee9df',0,0.85); stl=imgmat('wSteel',TEX+'steel.webp',0.9,1.0,0.32); wn=imgmat('wWalnut',TEX+'walnut.webp',0.75,0.0,0.32,coat=0.5); T=0.20; y0=-D/2; P={}
    xl,xr=X-W/2,X+W/2; zb=-PIT
    def wall(size,loc): box(size,loc,c,bevel=0)
    def cut(x,z,w,h): box((w,0.012,h),(x,y0-0.006,z),ct,bevel=0)
    wall((W+2*T,T,H+PIT+T),(X,D/2+T/2,(H-PIT-T)/2)); wall((T,D,H+PIT),(xr+T/2,0,(H-PIT)/2)); cut(xr+T/2,(H-PIT)/2,T,H+PIT)
    wall((W+2*T,D,T),(X,0,zb-T/2)); cut(X,zb-T/2,W+2*T,T)
    # landing side: wall pieces between the door openings, floor slabs
    dh=2.12
    zs=[k*F0 for k in range(n)]; prev=zb
    for z in zs:
        wall((T,D,z-prev),(xl-T/2,0,(z+prev)/2)); cut(xl-T/2,(z+prev)/2,T,z-prev)
        for s in (-1,1): wall((T,(D-0.95)/2,dh),(xl-T/2,s*(0.475+(D-0.95)/4),z+dh/2)) if s>0 else None
        prev=z+dh
        L=landing_; wall((L,D+T,T),(xl-T-L/2,T/2,z-T/2-0.02)); cut(xl-T-L/2,z-T/2-0.02,L,T); box((L,D+T,0.02),(xl-T-L/2,T/2,z-0.01),fl,bevel=0); box((L,0.05,F0-T-0.02),(xl-T-L/2,D/2+T-0.02,z+(F0-T)/2),wl,bevel=0)
    wall((T,D,H-prev),(xl-T/2,0,(H+prev)/2)); cut(xl-T/2,(H+prev)/2,T,H-prev)
    L=landing_; wall((L,D+T,T),(xl-T-L/2,T/2,n*F0-T/2-0.02)); cut(xl-T-L/2,n*F0-T/2-0.02,L,T)
    # stage 1: rails + brackets
    yr=D/2-0.12
    if stage>=1:
        trail(mm,X-0.10,yr+0.05,zb+0.02,H-0.12,'y-',1.35); 
        for q in (-1,1): trail(mm,xr-0.20 if False else xr-0.06,q*0.50,zb+0.02,H-0.12,'x-',0.9) if kind!='hyd' else None
        k=0; z=zb+0.55
        while z<H-0.2:
            box((0.26,0.075,0.010),(X-0.10,yr+0.085,z),mm.navy,bevel=0); box((0.26,0.010,0.10),(X-0.10,yr+0.112,z+0.045),mm.navy,bevel=0)
            for q in (-1,1):
                if kind!='hyd': box((0.07,0.20,0.010),(xr-0.035,q*0.50,z),mm.navy,bevel=0)
            z+=1.25
        P['rails']=(X-0.10,yr-0.02,H-0.75)
    # stage 2: landing doors
    if stage>=2:
        for z in zs:
            box((0.045,0.95,dh-0.02),(xl+0.012,0,z+dh/2),stl,bevel=0); box((0.12,1.04,0.10),(xl-0.02,0,z+dh+0.04),mm.dsteel,bevel=0.002); box((0.10,1.0,0.02),(xl+0.02,0,z-0.01),mm.alu,bevel=0); box((0.012,0.07,0.20),(xl-T-0.008,0.66,z+1.08),mm.steel,bevel=0.002)
        P['ldoor']=(xl+0.03,-0.475,zs[-1]+1.25 if level!=n-1 else zs[0]+1.35)
    # stage 3: pit buffers, machine
    zc=level*F0; cw,cd,ch=1.12,1.30,2.20; cx=X-0.16
    if stage>=3:
        for q in ((cx,0.0),(xr-0.22,0.0)) if kind!='hyd' else ((cx-0.3,0.25),(cx+0.3,0.25)):
            cyl(0.075,0.05,(q[0],q[1],zb+0.025),'Z',mm.navy,bevel=0.002); spring(q[0],q[1],zb+0.05,0.46,0.055,mm.red); cyl(0.068,0.02,(q[0],q[1],zb+0.52),'Z',mm.dsteel,bevel=0.002)
        P['buffer']=(cx-0.05,-0.06,zb+0.35)
    if stage>=3 and kind=='mr':
        # machine room
        MH=2.35; wall((W+2*T,D+T,T),(X,T/2,H+T/2)); cut(X,H+T/2,W+2*T,T); zt=H+T
        wall((W+2*T,T,MH),(X,D/2+T/2,zt+MH/2)); wall((T,D,MH),(xr+T/2,0,zt+MH/2)); cut(xr+T/2,zt+MH/2,T,MH); wall((T,D,MH),(xl-T/2,0,zt+MH/2)); cut(xl-T/2,zt+MH/2,T,MH); wall((W+2*T,D+T,T*0.8),(X,T/2,zt+MH+T*0.4)); cut(X,zt+MH+T*0.4,W+2*T,T*0.8)
        with G() as g: geared(mm,0,0,0)
        for o in list(g.o):
            if o.name.startswith('rope'): bpy.data.objects.remove(o); g.o.remove(o)
        g.place((X+0.235,-0.02,zt+0.05),(0,0,0),1.0); gx=X+0.035; gz=zt+0.05+0.42
        box((0.62,0.30,1.55),(xl+0.42,D/2-0.18,zt+0.80),mm.light,bevel=0.004); P['cabinet']=(xl+0.35,D/2-0.34,zt+1.25)
        for i,c_ in enumerate(('#2fbf6b','#d6322a')): cyl(0.022,0.02,(xl+0.32+i*0.10,D/2-0.335,zt+1.34),'Y',mat('lmp'+c_,c_,emit=3 if i==0 else 0.4),bevel=0.002)
        box((0.7,0.02,0.45),(X+0.45,D/2-0.012,zt+1.70),mat('sky','#e9f2ff',emit=4.0),bevel=0); quiet(area((X,-0.3,zt+MH-0.08),(X,0,zt),0.8,38,'#fff3e2'))
        P|=dict(machine=(X+0.62,-0.20,zt+0.05+0.80),sheave=(gx-0.10,-0.40,gz+0.05)); rx0,rx1,rtop=gx-0.29,gx+0.29,gz; yrp=-0.35
        governor(mm,xl+0.27,-0.66,zt,1.18); P['governor']=(xl+0.27,-0.72,zt+0.27)  # in front, where the reader can see it
    if stage>=3 and kind=='mrl':
        with G() as g: gearless(mm,0,0,0)
        for o in list(g.o):
            if o.name.startswith('rope'): bpy.data.objects.remove(o); g.o.remove(o)
        zt=H-1.0; g.place((X+0.34,0.05,zt),(0,0,0),0.86); rx0,rx1,rtop=X+0.34-0.146,X+0.34+0.146,zt+0.36; yrp=-0.135; wall((W+2*T,D+T,T),(X,T/2,H+T/2)); cut(X,H+T/2,W+2*T,T)
        P['machine']=(X+0.34,-0.10,zt+0.62); box((0.05,0.42,1.5),(xl-T-0.03,0.70,zs[-1]+0.95),mm.light,bevel=0.004); P['cabinet']=(xl-T-0.05,0.55,zs[-1]+1.25)
    if kind=='hyd' and stage>=3: wall((W+2*T,D+T,T),(X,T/2,H+T/2)); cut(X,H+T/2,W+2*T,T)
    # stage 4: car, counterweight, ropes
    if stage>=4:
        with G() as g:
            box((cw,cd,0.05),(0,0,0.0),wn,bevel=0); box((cw,0.03,ch),(0,cd/2,ch/2),wn,bevel=0); box((0.03,cd,ch),(cw/2,0,ch/2),stl,bevel=0); box((cw,cd,0.04),(0,0,ch),mm.white,bevel=0); box((cw*0.7,cd*0.6,0.012),(0,0.1,ch-0.03),mat('cabL','#fff0d8',emit=10),bevel=0)
            box((0.03,cd,0.09),(-cw/2,0,ch-0.045),mm.dsteel,bevel=0); box((0.03,0.16,ch),(-cw/2,cd/2-0.08,ch/2),stl,bevel=0); tube([(-cw/2+0.12,cd/2-0.06,0.92),(cw/2-0.12,cd/2-0.06,0.92)],0.018,mm.steel); box((0.5,0.006,0.8),(0.05,cd/2-0.018,1.52),mat('mirror','#f3f6f8',1.0,0.015),bevel=0); box((0.012,0.17,0.72),(cw/2-0.02,-0.18,1.25),mm.steel,bevel=0.002)
            for k in range(4): cyl(0.017,0.01,(cw/2-0.03,-0.18,1.42-k*0.075),'X',mat('ring','#2f9bff',emit=9) if k==1 else mm.alu,bevel=0.001,n=24)
            # sling
            for z in (-0.09,ch+0.14): box((cw+0.10,0.10,0.13),(0,0.08,z),mm.navy,bevel=0.004)
            box((0.10,0.05,ch+0.36),(0.06,cd/2+0.055,ch/2+0.02),mm.navy,bevel=0.003); 
            for z in (-0.10,ch+0.22): box((0.13,0.10,0.10),(0.06,cd/2+0.10,z),mm.yellow,bevel=0.006)
            for q in (-0.55,0.55): box((0.016,0.016,0.5),(q*0.9,-cd/2+0.05,ch+0.27),mm.yellow,bevel=0); 
            box((cw*0.95,0.016,0.016),(0,-cd/2+0.05,ch+0.52),mm.yellow,bevel=0)
        g.place((cx,0,zc+0.025)); quiet(area((cx,-0.1,zc+ch-0.08),(cx,0,zc),0.6,14,'#ffeccf'))
        P|=dict(car=(cx+0.30,-cd/2,zc+1.05),sling=(cx-0.25,0.03,zc+ch+0.17),cop=(cx+cw/2-0.04,-0.18,zc+1.35))
        if kind!='hyd':
            zw=(n-1-level)*F0+0.10 if n>1 else 0.8; 
            if zw==zc: zw=zc
            for q in (-1,1): box((0.17,0.05,2.10),(xr-0.24,q*0.50,zw+1.05),mm.navy,bevel=0.003)
            for z in (0.02,2.08): box((0.17,1.05,0.07),(xr-0.24,0,zw+z),mm.navy,bevel=0.003)
            for k in range(14): box((0.15,0.94,0.098),(xr-0.24,0,zw+0.11+k*0.102),mm.iron,bevel=0.006)
            P['cwt']=(xr-0.24,-0.50,zw+0.80)
        if kind=='mr':
            for k in range(5): 
                yy=yrp+0.0+(k-2)*0.022; tube([(rx0,yy,rtop),(rx0-0.0,yy,rtop-0.6),(cx+0.0,0.08+(k-2)*0.03,zc+ch+0.24)],0.0072,mm.rope,res=4); tube([(rx1,yy,rtop),(rx1+0.0,yy,rtop-0.6),(xr-0.24,(k-2)*0.03,zw+2.12)],0.0072,mm.rope,res=4)
            P['ropes']=(cx+0.02,0.05,zc+ch+0.9)
        if kind=='mrl':
            for k in range(4):
                yy=yrp+(k-1.5)*0.02; tube([(rx0,yy,rtop),(cx+0.25,0.08+(k-1.5)*0.025,zc+ch+0.26)],0.0062,mm.rope,res=4); tube([(rx1,yy,rtop),(xr-0.24,(k-1.5)*0.025,zw+2.12)],0.0062,mm.rope,res=4)
            P['ropes']=(cx+0.24,0.05,zc+ch+0.6)
        if kind=='hyd':
            cr=mat('chrome2','#e6eaee',1.0,0.06); cyl(0.085,PIT+1.35,(cx+0.40,yr-0.10,zb+(PIT+1.35)/2),'Z',mm.navy,bevel=0.003); cyl(0.058,zc+ch-1.2+0.2,(cx+0.40,yr-0.10,(1.35+zc+ch)/2-0.05),'Z',cr,bevel=0); P['piston']=(cx+0.40,yr-0.17,zb+0.95)
            with G() as g: hyd_unit(mm)
            g.place((xl-T-0.62,-0.18,0.0),(0,0,0),0.95); P['unit']=(xl-T-0.75,-0.40,0.45); hm=mat('hose','#16181c',0,0.45); tube([(xl-T-0.30,-0.18,0.72),(xl-T-0.08,-0.25,0.55),(xl-T-0.06,-0.45,0.06),(xl+0.10,-0.40,-0.35),(cx+0.25,yr-0.2,-0.75)],0.022,hm,smooth=True)
        # governor rope
    return P

def backdrop(mm,c='#e6ebf1',y=3.0,z=-1.47):
    f=mat('stuB'+c,c,0,0.6); box((60,30,0.05),(0,0,z-0.025),f,bevel=0); box((60,0.05,30),(0,y,10),f,bevel=0)
def tower_lights(x=0,z=3,k=1.0):
    quiet(area((x-6,-7,z+6),(x,0,z),4.0,900*k,'#fff4e6'),True); quiet(area((x+6.5,-6,z+1.5),(x,0,z),3.0,420*k,'#e0eaff'),True); quiet(area((x,-7,z-2.0),(x,0,z-2),2.6,200*k,'#ffffff'))

def cutaway():
    s,mm=start(1080,1620,hi=50,pct=42); world('#eef3f9','#c9d3df',0.50); P=tower(mm,0,n=2,kind='mr',level=0); backdrop(mm); tower_lights(0,3.6); s.view_settings.exposure=0.12
    camera((-3.9,-16.6,5.3),(-0.50,0,3.93),lens=45.5); done(P)
def elevator_types():
    s,mm=start(hi=52); world('#eef3f9','#c9d3df',0.42); backdrop(mm,'#dbe3ec'); Q={}
    for k,(kd,x,l) in enumerate((('mr',-4.5,1),('mrl',0.35,0),('hyd',5.1,1))): P=tower(mm,x,n=2,kind=kd,level=l,landing_=1.35); Q|={kd+'_'+a:b for a,b in P.items()}
    tower_lights(0,3.2,1.5); s.view_settings.exposure=0.12; camera((-3.4,-21.5,6.4),(-0.25,0,4.12),lens=36.5); done(Q)
def stages():
    s,mm=start(1280,760,hi=48); world('#eef3f9','#c9d3df',0.42); backdrop(mm); 
    for k,st in enumerate((1,2,3,4)): tower(mm,-6.6+k*4.4,n=2,kind='mr',level=0,stage=st,landing_=1.05)
    tower_lights(0,3.4,1.7); s.view_settings.exposure=0.12; camera((-2.8,-28.5,6.6),(-0.10,0,3.95),lens=48.5); done()

def shaft_dimensions():
    """looking down into the shaft at floor level, the car standing below the landing"""
    s,mm=start(hi=56); world('#eef2f7','#c3ccd8',0.40); c=mat('conc1','#b4b8ba',0,0.86,bump=0.45,bscale=14,var=0.10,vscale=1.3); W,D,T=1.75,1.85,0.22
    fl=imgmat('obfl',TEX+'marble.webp',0.6,0,0.2,coat=0.4)
    # floor slab around the shaft, with the opening
    for sx in (-1,1): box((3.0,D+2*T+3.2,0.22),(sx*(W/2+T+1.5),0,-0.11),c,bevel=0)
    for sy in (-1,1): box((W+2*T,1.6,0.22),(0,sy*(D/2+T+0.8),-0.11),c,bevel=0)
    # shaft walls standing above the slab, cut at 0.45 m, front one with the door opening
    H=0.52; zb=-3.4; ct=mat('cutF','#3c4653',0,0.7); dw=0.90
    def w(sx,sy,x,y): box((sx,sy,H-zb),(x,y,(H+zb)/2),c,bevel=0); box((sx,sy,0.012),(x,y,H+0.006),ct,bevel=0)
    w(T,D+2*T,-W/2-T/2,0); w(T,D+2*T,W/2+T/2,0); w(W,T,0,D/2+T/2)
    for q in (-1,1): w((W-dw)/2,T,q*(dw/2+(W-dw)/4),-D/2-T/2)
    box((dw,T,-zb),(0,-D/2-T/2,zb/2-0.001),c,bevel=0); box((dw+0.02,0.10,0.02),(0,-D/2+0.05,-0.008),mm.alu,bevel=0)
    box((W,D,0.1),(0,0,zb),mm.dark,bevel=0)
    # car seen from above: roof, sling, handrail, fan; and its door operator
    stl=imgmat('wSteel',TEX+'steel.webp',0.9,1.0,0.32); cw,cd=1.18,1.18; cy=-0.17; z=-0.62
    box((cw,cd,2.2),(0,cy,z-1.1),stl,bevel=0.004); box((cw-0.06,cd-0.06,0.012),(0,cy,z+0.006),mm.light,bevel=0); box((cw+0.20,0.12,0.12),(0,cy+0.05,z+0.10),mm.navy,bevel=0.004)
    for q in (-1,1): box((0.05,0.12,2.6),(q*(cw/2+0.075),cy+0.05,z-1.1),mm.navy,bevel=0.003); box((0.10,0.12,0.12),(q*(cw/2+0.10),cy+0.05,z+0.12),mm.yellow,bevel=0.006); trail(mm,q*(W/2-0.035),cy+0.05,zb,H-0.03,'x-' if q>0 else 'x+',1.1)
    box((cw*0.98,0.14,0.16),(0,cy-cd/2-0.05,z-0.02),mm.dsteel,bevel=0.004); lathe([(0,0),(0.10,0),(0.10,0.05),(0,0.05)],(0.30,cy+0.32,z+0.012),'Z',mm.dark,n=48)
    for k in range(5): tube([(-0.05+k*0.025,cy+0.05,z+0.16),(-0.05+k*0.025,cy+0.05,1.6)],0.0065,mm.rope,res=5)
    # counterweight behind
    zw=-0.55
    for q in (-1,1): box((0.05,0.16,2.0),(q*0.50,D/2-0.17,zw-1.0),mm.navy,bevel=0.002); trail(mm,q*0.60,D/2-0.17,zb,H-0.03,'x-' if q>0 else 'x+',0.8)
    box((1.05,0.16,0.07),(0,D/2-0.17,zw),mm.navy,bevel=0.003); 
    for k in range(8): box((0.93,0.14,0.10),(0,D/2-0.17,zw-0.13-k*0.105),mm.iron,bevel=0.006)
    for k in range(5): tube([(-0.05+k*0.025,D/2-0.17,zw),(-0.05+k*0.025,D/2-0.17,1.6)],0.0065,mm.rope,res=5)
    quiet(area((-2.6,-2.4,4.2),(0,0,-0.2),1.4,230,'#fff3e4'),True); quiet(area((2.6,1.5,3.8),(0,0,-0.2),1.2,110,'#e2ecff'),True)
    with G() as g: tape(mm)
    g.place((1.42,-1.28,0.0),(0,0,R(150)),1.7)
    s.view_settings.exposure=0.30; camera((-0.75,-2.95,3.55),(0.10,-0.10,-0.12),lens=36); done(dict(wl=(-W/2,D/2,H),wr=(W/2,D/2,H),dl=(W/2,-D/2,H),dr=(W/2,D/2,H),ol=(-dw/2,-D/2-T,H),orr=(dw/2,-D/2-T,H),wf0=(-W/2,-D/2,H),wf1=(W/2,-D/2,H),lb=(-W/2,-D/2,H),lt=(-W/2,D/2,H)))

def installation_cost():
    s,mm=start(hi=56); world('#e9e4da','#b7b3aa',0.26); c=mat('conc2','#aeb0ae',0,0.88,bump=0.5,bscale=11,var=0.13,vscale=1.1); fl=mat('concF','#9a9b99',0,0.8,bump=0.45,bscale=16,var=0.16,vscale=1.0); W,D,T=1.8,1.85,0.22; y0=0.0
    box((8,5.5,0.1),(0,-2.75,-0.05),fl,bevel=0); dw,dh=1.10,2.25
    for q in (-1,1): box((3.2,T,3.4),(q*(dw/2+1.6),T/2,1.7),c,bevel=0)
    box((dw,T,3.4-dh),(0,T/2,(3.4+dh)/2),c,bevel=0)
    # chalk level line and door marks
    ch=mat('chalk','#2563c9',0,0.9); box((6.4,0.002,0.004),(0,-0.001,1.0),ch,bevel=0)
    # the shaft beyond: walls, rails with brackets, car frame, hanging lamp
    for q in (-1,1): box((T,D,9),(q*(W/2+T/2),T+D/2,2.0),c,bevel=0)
    box((W+2*T,T,9),(0,T+D+T/2,2.0),c,bevel=0); box((W,D,0.1),(0,T+D/2,-1.4),fl,bevel=0)
    yc=T+0.88
    for q in (-1,1):
        trail(mm,q*(W/2-0.10),yc,-1.4,6.0,'x-' if q>0 else 'x+',1.35)
        for z in (-0.5,0.62,1.74,2.86): box((0.14,0.28,0.012),(q*(W/2-0.055),yc,z),mm.navy,bevel=0.001); box((0.012,0.28,0.12),(q*(W/2-0.008),yc,z+0.054),mm.navy,bevel=0.001); bolts((q*(W/2-0.016),yc,z+0.06),'X',0.085,2,mm.steel,0.010,0.012)
    for q in (-1,1): trail(mm,q*0.62,T+D-0.14,-1.4,6.0,'x-' if q>0 else 'x+',0.95)
    # car frame (sling) resting low, platform with plywood
    z0=0.02; 
    for q in (-1,1): box((0.07,0.14,3.0),(q*0.70,yc,z0+1.45),mm.navy,bevel=0.004); 
    box((1.50,0.16,0.16),(0,yc,z0+2.90),mm.navy,bevel=0.005); box((1.50,0.16,0.14),(0,yc,z0-0.06),mm.navy,bevel=0.005); box((1.22,1.30,0.035),(0,yc-0.05,z0+0.03),imgmat('ply',TX('oak'),0.7,0.0,0.7),bevel=0.002)
    for q in (-1,1): tube([(q*0.66,yc-0.62,z0+0.03),(q*0.70,yc-0.05,z0+1.0)],0.014,mm.steel)
    for k in range(4): tube([(-0.045+k*0.03,yc,z0+2.98),(-0.045+k*0.03,yc,6)],0.0065,mm.rope,res=5)
    # work light
    y=mat('wlY','#e8b51c',0,0.4); 
    with G() as g: box((0.20,0.07,0.14),(0,0,0),y,bevel=0.010); box((0.175,0.006,0.115),(0,-0.036,0),mat('wlE','#fff3dc',emit=22),bevel=0.002); tube([(-0.13,0.0,-0.02),(-0.13,0.0,-0.15),(0.13,0.0,-0.15),(0.13,0.0,-0.02)],0.009,mm.dark)
    g.place((0.36,yc+0.30,0.22),(R(-28),0,R(-160))); quiet(area((0.30,yc+0.22,0.28),(-0.2,yc+0.2,2.6),0.25,62,'#ffe9c8'))
    # barrier in front of the opening
    red=mat('barR','#c8321f',0,0.45); wh=mat('barW','#f3f3ef',0,0.45)
    for q in (-1,1): box((0.05,0.05,1.10),(q*0.78,-0.24,0.55),wh,bevel=0.004); box((0.34,0.34,0.035),(q*0.78,-0.24,0.018),mm.rubber,bevel=0.008)
    for z in (0.55,1.02):
        for k in range(8): box((1.56/8,0.022,0.13),(-0.78+1.56/8*(k+0.5),-0.27,z),red if k%2 else wh,bevel=0.0015,seg=1)
    # rails and door packages waiting on the left, tools on the right
    for k in range(4):
        with G() as g: trail(mm,0,0,0,2.6,'y-',1.3)
        g.place((-2.42+k*0.12,-0.12-0.02*k,0),(R(-4),0,0))
    for k in range(3): carton(mm,0.52,0.16,2.15,(1.78+k*0.10,-0.20-k*0.19,0),-4,None,('#b98d5c','#a97e50','#c39a6a')[k])
    with G() as g: hardhat(mm,'#e8b51c')
    g.place((1.12,-0.86,0.0),(0,0,R(-120)),1.1)
    tb=mat('tbR','#b3261e',0,0.32,coat=0.5,bump=0.05)
    with G() as g:
        box((0.46,0.22,0.012),(0,0,0.006),tb,bevel=0.002)
        for s_ in (-1,1): box((0.46,0.010,0.17),(0,s_*0.105,0.085),tb,bevel=0.003); box((0.010,0.22,0.17),(s_*0.225,0,0.085),tb,bevel=0.003)
        box((0.45,0.21,0.004),(0,0,0.105),mm.dark,bevel=0); tube([(-0.225,0,0.15),(-0.225,0,0.265),(0.225,0,0.265),(0.225,0,0.15)],0.0085,mm.steel); cyl(0.014,0.30,(0,0,0.265),'X',mm.rubber,bevel=0.003)
    g.place((-1.38,-0.62,0),(0,0,R(12)),1.25)
    for k in range(3):
        with G() as g: spanner(mm,0.22+0.03*k)
        g.place((-1.55+0.05*k,-0.64+0.03*k,0.145+0.006*k),(0,R(-6),R(12+6*k)),1.2)
    quiet(area((-2.4,-3.6,3.1),(0,0,1.0),1.8,150,'#fff0dc')); quiet(area((2.6,-3.0,2.6),(0,0,1.0),1.3,70,'#e2ebff'))
    s.view_settings.exposure=0.36; camera((-0.80,-4.25,1.52),(0.02,0,1.06),lens=27,fstop=7,focus=(0,0,1.1)); done()

if __name__=='__main__': globals()[scenes.name]()
