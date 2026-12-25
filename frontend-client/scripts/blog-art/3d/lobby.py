import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from paths import *
from cabin import *
random.seed(7)

def tile_floor(mm,x0,x1,y0,y1,z=0.0,step=0.8,tex='marble',grout='#8f8a82',rough=0.12,name='tile',scale=0.45):
    m=imgmat('ft_'+name,TEX+tex+'.webp',scale,0.0,rough,coat=0.5); box((x1-x0,y1-y0,0.04),((x0+x1)/2,(y0+y1)/2,z-0.0245),mat('grout'+name,grout,0,0.9),bevel=0)
    nx=int(math.ceil((x1-x0)/step)); ny=int(math.ceil((y1-y0)/step))
    for i in range(nx):
        for j in range(ny):
            a,b=x0+i*step,y0+j*step; w=min(step,x1-a); h=min(step,y1-b)
            if w>0.05 and h>0.05: box((w-0.004,h-0.004,0.02),(a+w/2,b+h/2,z-0.010),m,bevel=0.0012,seg=1)
    return m

def plant(loc,s=1.0,pot='#e9e5de',n=17):
    x,y,z=loc; p=mat('pot'+pot,pot,0,0.45,bump=0.1,bscale=60)
    lathe([(0.0,0.0),(0.13*s,0.0),(0.175*s,0.36*s),(0.165*s,0.36*s),(0.150*s,0.31*s),(0.0,0.31*s)],(x,y,z),'Z',p); cyl(0.15*s,0.01,(x,y,z+0.315*s),'Z',mat('soil','#3a2a1d',0,0.95,bump=0.8,bscale=70),bevel=0)
    leaf=mat('leaf','#2f5f38',0,0.42,var=0.12,vscale=16)
    for k in range(n):
        a=random.uniform(0,6.283); r=random.uniform(0.0,0.09)*s; h=random.uniform(0.48,0.92)*s; w=random.uniform(0.026,0.040)*s; lean=random.uniform(0.02,0.20)*h; tw=random.uniform(-0.8,0.8)
        bm=bmesh.new(); prev=None; N=10
        for i in range(N+1):
            t=i/N; ww=w*(0.75+0.6*t-1.32*t**3)+0.0008; ca=a+tw*t; c=Vector((x+r*math.cos(a)+lean*t*t*math.cos(a),y+r*math.sin(a)+lean*t*t*math.sin(a),z+0.31*s+h*t)); d=Vector((-math.sin(ca),math.cos(ca),0)); q=Vector((math.cos(ca),math.sin(ca),0))
            v=[bm.verts.new(c-d*ww),bm.verts.new(c+q*ww*0.35),bm.verts.new(c+d*ww)]
            if prev: bm.faces.new((prev[0],prev[1],v[1],v[0])); bm.faces.new((prev[1],prev[2],v[2],v[1]))
            prev=v
        from kit import _obj; o=_obj('leaf',bm,leaf); 
        so=o.modifiers.new('s','SOLIDIFY'); so.thickness=0.002

def landing(mm,x=0,wall=None,frame=None,panel=None,openf=0.8,W=0.90,H=2.10,kind='center',T=0.20,x0=-2.4,x1=2.4,HT=2.75,disp='3',lop=True,yf=-0.06,lopside=1):
    """a landing entrance in a wall whose face is at y=yf-T; the shaft is at y>0"""
    wall=wall or imgmat('wallMarble',TEX+'marble.webp',0.42,0.0,0.22,coat=0.4); frame=frame or mm.steelb; panel=panel or mm.steelb; yw=yf-T/2; f=yf-T
    l,r=x-W/2-0.10,x+W/2+0.10; top=H+0.12
    box((l-x0,T,HT),((x0+l)/2,yw,HT/2),wall,bevel=0.002); box((x1-r,T,HT),((r+x1)/2,yw,HT/2),wall,bevel=0.002); box((r-l,T,HT-top),((l+r)/2,yw,(HT+top)/2),wall,bevel=0.002)
    # frame
    for s in (-1,1): box((0.10,T+0.03,H+0.12),(x+s*(W/2+0.05),yw-0.012,(H+0.12)/2),frame,bevel=0.004)
    box((W,T+0.03,0.12),(x,yw-0.012,H+0.06),frame,bevel=0.004)
    # sill
    box((W+0.02,0.11,0.02),(x,yf-0.085,-0.008),mm.alu,bevel=0.001)
    for k in range(3): box((W,0.006,0.004),(x,yf-0.11+k*0.024,0.0035),mm.rubber,bevel=0)
    # panels
    if kind=='center':
        for s in (-1,1): box((W/2+0.012,0.03,H+0.02),(x+s*(W/4+openf*W/2),yf-0.065,H/2+0.012),panel,bevel=0.004,name='lp')
    elif kind=='tele':
        for k,(d,off) in enumerate(((1.0,0.0),(0.5,0.036))): box((W/2+0.03,0.03,H+0.02),(x+W/4*(1 if k==0 else -1)+(openf*W*0.5*(1 if k==0 else 2)),yf-0.045-off+0.036,H/2+0.012),panel,bevel=0.004,name='lp')
    # landing panel and display
    if lop:
        X=x+lopside*(W/2+0.34); Y=f
        box((0.115,0.014,0.30),(X,Y-0.006,1.08),mm.steelb,bevel=0.004)
        t=digits_tex('lop'+disp,disp,(240,200),fg=(120,205,255),bg=(5,7,10),fs=140); box((0.078,0.004,0.062),(X,Y-0.014,1.165),mat('dispglass','#07090c',0,0.08,coat=1),bevel=0.001); decal(t,(0.062,0.052),(X,Y-0.0167,1.165),'Y-',emit=2.4,name='lopd'+disp)
        for k,z in enumerate((1.075,1.005)):
            cyl(0.024,0.006,(X,Y-0.015,z),'Y',mm.steel,bevel=0.001,n=48); cyl(0.0195,0.010,(X,Y-0.017,z),'Y',mat('btnface','#cfd4da',1.0,0.25),bevel=0.0015,n=48)
            if k==0: lathe([(0.0198,-0.0055),(0.0232,-0.0055),(0.0232,0.0055),(0.0198,0.0055)],(X,Y-0.0175,z),'Y',mat('ring','#2f9bff',emit=9),n=48)
            a=0.007*(1 if k==0 else -1); bm=bmesh.new(); vs=[bm.verts.new((X+p,Y-0.0226,z+q)) for p,q in ((-0.008,-a),(0.008,-a),(0,a))]; bm.faces.new(vs); from kit import _obj; _obj('arr',bm,mm.dark,smooth=False)
    return f

def cabin_front(mm,x=0,W=1.40,dw=0.90,H=2.30,dh=2.10,openf=0.8):
    """inner return panels and the car doors seen past the landing doors"""
    for s in (-1,1): box(((W-dw)/2,0.04,H),(x+s*(dw/2+(W-dw)/4),0.02,H/2),mm.steelb,bevel=0.002)
    box((dw,0.04,H-dh),(x,0.02,(H+dh)/2),mm.steelb,bevel=0.002); box((dw+0.02,0.05,0.02),(x,-0.012,-0.008),mm.alu,bevel=0.001)
    for s in (-1,1): box((dw/2,0.025,dh),(x+s*(dw/4+openf*dw/2),-0.022,dh/2+0.01),mm.steelb,bevel=0.003)

def hall(mm,y0=-4.6,x0=-2.4,x1=2.4,HT=2.75,yw=-0.26,side='#e8e2d8',ceil='#f3f0ea',floor='marble',cove=True):
    tile_floor(mm,x0,x1,y0,yw+0.12,tex=floor); w=mat('side'+side,side,0,0.75,bump=0.12,bscale=60)
    for x in (x0,x1): box((0.1,yw-y0,HT),(x+(0.05 if x>0 else -0.05),(yw+y0)/2,HT/2),w,bevel=0)
    box((x1-x0,0.1,HT),(0,y0-0.05,HT/2),w,bevel=0); box((x1-x0,yw-y0,0.06),((x0+x1)/2,(yw+y0)/2,HT+0.03),mat('ceil'+ceil,ceil,0,0.85),bevel=0)
    for x in (x0,x1): box((0.012,yw-y0,0.09),(x-(0.006 if x>0 else -0.006),(yw+y0)/2,0.045),mm.dark,bevel=0.001)
    if cove: box((x1-x0-0.3,0.03,0.02),(0,yw-0.10,HT-0.012),mat('cove','#ffe6c4',emit=14),bevel=0)
    S=mat('spot2','#fff3e0',emit=26)
    for sx in (-1.2,0,1.2):
        for y in (yw-0.75,yw-2.1,yw-3.4): cyl(0.045,0.006,(sx,y,HT-0.004),'Z',S,bevel=0,n=32); lathe([(0.045,-0.006),(0.060,-0.006),(0.060,0.002),(0.045,0.002)],(sx,y,HT-0.004),'Z',mm.white,n=40)
