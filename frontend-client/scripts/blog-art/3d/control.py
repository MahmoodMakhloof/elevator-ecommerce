import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from paths import *
from cabin import *

def pcb_tex(seed=3,w=1400,h=1000):
    from PIL import Image,ImageDraw,ImageFilter
    random.seed(seed); im=Image.new('RGB',(w,h),(16,74,50)); d=ImageDraw.Draw(im)
    for k in range(260):
        x,y=random.randrange(w),random.randrange(h); pts=[(x,y)]
        for _ in range(random.randint(2,5)):
            L=random.choice((40,80,120,200)); dx,dy=random.choice(((1,0),(-1,0),(0,1),(0,-1),(.7,.7),(-.7,.7))); x+=dx*L; y+=dy*L; pts.append((x,y))
        d.line(pts,fill=(28,104,72),width=random.choice((3,4,6)))
    for k in range(420):
        x,y=random.randrange(w),random.randrange(h); r=random.choice((4,5,6)); d.ellipse([x-r,y-r,x+r,y+r],fill=(196,170,96)); d.ellipse([x-2,y-2,x+2,y+2],fill=(20,40,30))
    for k in range(120):
        x,y=random.randrange(w),random.randrange(h); d.rectangle([x,y,x+random.choice((18,26,34)),y+10],outline=(225,232,226),width=2)
    p=HERE+'/tex_pcb%d.png'%seed; im.save(p); return p

def chip(x,y,z,w,h,d=0.006,m=None,pins=True,mm=None):
    """black IC on a vertical board (faces -Y)"""
    box((w,d,h),(x,y-d/2,z),m or mm.rubber,bevel=0.0008,name='ic')
    if pins:
        n=int(w/0.0045)
        for k in range(n):
            for s in (-1,1): box((0.0018,0.003,0.006),(x-w/2+(k+0.5)*w/n,y-0.0015,z+s*(h/2+0.002)),mm.steel,bevel=0)

def contactor(x,y,z,mm,m=None,w=0.055,h=0.095,d=0.085):
    b=m or mat('ctBody','#dfe3e6',0,0.42,bump=0.05); k=mat('ctBlack','#1d2126',0,0.45)
    box((w,d*0.62,h),(x,y-d*0.31,z),k,bevel=0.003); box((w*0.96,d*0.42,h*0.56),(x,y-d*0.80,z),b,bevel=0.004); box((w*0.40,0.006,h*0.22),(x,y-d*1.02,z),k,bevel=0.002)
    for s in (-1,1):
        for q in (-1,0,1):
            cyl(0.0062,0.006,(x+q*w*0.30,y-d*0.62,z+s*h*0.38),'Y',mm.steel,bevel=0.0008,n=24); box((0.0085,0.002,0.0016),(x+q*w*0.30,y-d*0.62-0.0032,z+s*h*0.38),mm.rubber,bevel=0,rot=(0,R(random.choice((0,40,75))),0))
def breaker(x,y,z,mm,poles=1,on=True):
    w=0.0178*poles; b=mat('brBody','#eceff1',0,0.38)
    box((w-0.0008,0.050,0.082),(x,y-0.025,z),b,bevel=0.0022); box((w-0.0008,0.018,0.045),(x,y-0.058,z),b,bevel=0.0022)
    box((w*0.62 if poles==1 else w*0.8,0.016,0.012),(x,y-0.072,z+(0.008 if on else -0.008)),mat('toggle','#1f6fd1',0,0.35),bevel=0.002)
    for s in (-1,1):
        for q in range(poles): cyl(0.0040,0.003,(x-w/2+0.0178*(q+0.5),y-0.0505,z+s*0.031),'Y',mm.steel,bevel=0,n=20)
def terminals(x0,x1,y,z,mm,h=0.050):
    n=int((x1-x0)/0.0082); g=mat('termG','#b9bfc4',0,0.5); o=mat('termO','#3f7fd0',0,0.5)
    for k in range(n):
        x=x0+(k+0.5)*0.0082; box((0.0074,0.036,h),(x,y-0.018,z),o if k%9==4 else g,bevel=0.0008)
        for s in (-1,1): cyl(0.0024,0.002,(x,y-0.0365,z+s*h*0.28),'Y',mm.steel,bevel=0,n=14)
def duct(x0,x1,y,z,mm,h=0.045,vert=False):
    m=mat('duct','#8a939b',0,0.55); L=x1-x0
    if vert: box((h,0.055,L),(z,y-0.0275,(x0+x1)/2),m,bevel=0.0015)
    else: box((L,0.055,h),((x0+x1)/2,y-0.0275,z),m,bevel=0.0015)
    n=int(L/0.0125)
    for k in range(n):
        c=x0+(k+0.5)*0.0125
        for s in (-1,1):
            if vert: box((0.012,0.040,0.0045),(z+s*(h/2-0.003),y-0.036,c),mm.rubber,bevel=0)
            else: box((0.0045,0.040,0.012),(c,y-0.036,z+s*(h/2-0.003)),mm.rubber,bevel=0)
WC=('#c22a22','#1f57c4','#e8c51f','#1e1f22','#2a9d50','#e9ecef','#e07a1b','#7b4fb8')
def wires(a,b,n,spread,y,mm,sag=0.02,r=0.0021,cols=WC,seed=1,out=0.05):
    random.seed(seed)
    for k in range(n):
        c=random.choice(cols); m=mat('w'+c,c,0,0.42); dx=(k-(n-1)/2)*spread
        p=[(a[0]+dx,y,a[1]),(a[0]+dx,y-out*0.8-random.random()*0.012,a[1]+(b[1]-a[1])*0.18),((a[0]+b[0])/2+dx*0.5+random.uniform(-.01,.01),y-out-random.random()*0.015,(a[1]+b[1])/2-sag*random.random()),(b[0]+dx*0.8,y-out*0.8-random.random()*0.012,b[1]+(a[1]-b[1])*0.18),(b[0]+dx*0.8,y,b[1])]
        tube(p,r,m,smooth=True,res=4,name='wire')
def mainboard(x,y,z,mm,w=0.30,h=0.215,display='05',seed=3):
    p=pcb_tex(seed); box((w,0.0022,h),(x,y,z),mat('pcbE','#0f4a33',0,0.4),bevel=0); decal(p,(w,h),(x,y-0.0013,z),'Y-',rough=0.35,name='pcb%d'%seed)
    y-=0.0014
    for sx in (-1,1):
        for sz in (-1,1): cyl(0.0045,0.004,(x+sx*(w/2-0.009),y-0.002,z+sz*(h/2-0.009)),'Y',mm.steel,bevel=0.0006,n=6)
    chip(x-0.018,y,z+0.012,0.034,0.034,mm=mm); chip(x-0.075,y,z+0.022,0.030,0.012,mm=mm); chip(x-0.075,y,z-0.004,0.030,0.012,mm=mm); chip(x-0.075,y,z-0.030,0.030,0.012,mm=mm); chip(x+0.036,y,z-0.022,0.026,0.012,mm=mm)
    # seven segment display
    box((0.052,0.010,0.028),(x+0.062,y-0.005,z+0.052),mm.rubber,bevel=0.001); t=seg(display); decal(t,(0.046,0.024),(x+0.062,y-0.0106,z+0.052),'Y-',emit=6,name='seg'+display)
    for k in range(4): cyl(0.0042,0.006,(x+0.040+k*0.0145,y-0.004,z+0.022),'Y',mm.rubber,bevel=0.0008,n=20); box((0.010,0.004,0.010),(x+0.040+k*0.0145,y-0.002,z+0.022),mm.steel,bevel=0.0006)
    for k in range(12): 
        on=k in (0,1,3,6,7,10); box((0.0032,0.0022,0.0020),(x-0.125+k*0.0072,y-0.0011,z+0.072),mat('ledOn' if on else 'ledOff','#ff3b30' if on else '#6b1f1b',0,0.3,emit=14 if on else 0),bevel=0)
    rb=mat('relay','#2f63b8',0,0.4)
    for k in range(7): box((0.019,0.018,0.0165),(x-0.122+k*0.0232,y-0.009,z-0.062),rb,bevel=0.0012)
    cg=mat('conn','#3aa35a',0,0.45)
    for zz in (z-0.096,z+0.096):
        for k in range(26):
            xx=x-0.132+k*0.0106; box((0.0100,0.012,0.0135),(xx,y-0.006,zz),cg,bevel=0.0008); cyl(0.0027,0.002,(xx,y-0.0125,zz),'Y',mm.steel,bevel=0,n=14)
    for k in range(4): lathe([(0,0),(0.0062,0),(0.0062,0.016),(0,0.016)],(x+0.102+(k%2)*0.016,y-0.001,z-0.014-(k//2)*0.018),'Y',mat('cap','#1b2a4a',0,0.35),n=28,bevel=0.0008)
def seg(s):
    from PIL import Image,ImageDraw
    W,H=300,156; im=Image.new('RGB',(W,H),(12,4,4)); d=ImageDraw.Draw(im); on,off=(255,52,36),(44,12,10)
    S={'0':'abcdef','1':'bc','2':'abged','3':'abgcd','4':'fgbc','5':'afgcd','6':'afgedc','7':'abc','8':'abcdefg','9':'abcdfg','E':'afged','r':'eg','-':'g','F':'afge','H':'fbgec',' ':''}
    n=len(s); cw=W/n
    for i,c in enumerate(s):
        x0,x1=i*cw+cw*0.24,i*cw+cw*0.76; y0,ym,y1=20,H/2,H-20; t=8
        g={'a':(x0,y0,x1,y0),'g':(x0,ym,x1,ym),'d':(x0,y1,x1,y1),'f':(x0,y0,x0,ym),'b':(x1,y0,x1,ym),'e':(x0,ym,x0,y1),'c':(x1,ym,x1,y1)}
        for k,l in g.items(): d.line(l,fill=on if k in S.get(c,'') else off,width=t*2)
    p=HERE+'/tex_seg_%s.png'%s.replace(' ','_'); im.save(p); return p
def inverter(x,y,z,mm,w=0.15,h=0.25,d=0.15,disp='50.0'):
    g=mat('invG','#3b434c',0,0.45,bump=0.08); g2=mat('invL','#c8cdd2',0,0.42)
    box((w,d,h),(x,y-d/2,z),g,bevel=0.006,seg=3); box((w*0.94,0.010,h*0.60),(x,y-d-0.004,z+h*0.14),g2,bevel=0.005); 
    box((w*0.62,0.006,h*0.26),(x,y-d-0.011,z+h*0.27),mm.dark,bevel=0.003); decal(digits_tex('inv'+disp,disp,(320,130),fg=(120,230,255),bg=(8,20,26),fs=100),(w*0.50,h*0.12),(x,y-d-0.0145,z+h*0.32),'Y-',emit=2.4,name='invd'+disp)
    for i in range(5): box((0.013,0.004,0.010),(x-0.034+i*0.017,y-d-0.0155,z+h*0.195),mat('invB','#8e979f',0,0.4),bevel=0.0012)
    for k in range(9): box((w*0.80,0.004,0.0035),(x,y-d-0.0005,z-h*0.22-k*0.0075),mm.rubber,bevel=0)
    for k in range(10): box((0.002,d*0.9,h*0.92),(x+w/2+0.001,y-d*0.5,z),g,bevel=0) if False else None
def cabinet(mm,W=0.86,H=1.10,D=0.26,display='05',inv='50.0',door=True,yb=0.0,zc=1.25):
    """open elevator controller, back plate at y=yb, opening towards -Y"""
    e=mat('encl','#cfd4d9',0,0.42,coat=0.15,bump=0.12,bscale=420); pl=mat('backplate','#b7bcc1',1.0,0.42,var=0.05)
    t=0.0018; box((W,t*2,H),(0,yb+0.012,zc),e,bevel=0); box((W-0.05,0.003,H-0.05),(0,yb,zc),pl,bevel=0)
    for s in (-1,1): box((0.004,D,H),(s*W/2,yb-D/2+0.012,zc),e,bevel=0.001); box((0.022,0.004,H),(s*(W/2-0.011),yb-D+0.012,zc),e,bevel=0.001)
    for s in (-1,1): box((W,D,0.004),(0,yb-D/2+0.012,zc+s*H/2),e,bevel=0.001); box((W,0.004,0.022),(0,yb-D+0.012,zc+s*(H/2-0.011)),e,bevel=0.001)
    if door:
        a=R(112); box((W,0.022,H),(-W/2-math.cos(a-math.pi/2)*0+0.0,0,0),e,bevel=0.003,name='door'); d=bpy.context.collection.objects[-1]
        d.location=(-W/2+math.cos(math.pi-a+math.pi)*0,0,0); d.rotation_euler=(0,0,-a+math.pi); d.location=(-W/2-(W/2)*math.cos(math.pi-a)*-1*-1,yb-D+0.01-(W/2)*math.sin(a),zc)
    y=yb-0.002
    # ducts
    for z in (zc+0.47,zc+0.135,zc-0.165,zc-0.44): duct(-W/2+0.075,W/2-0.075,y,z,mm)
    for x in (-W/2+0.052,W/2-0.052): duct(zc-0.47,zc+0.50,y,x,mm,vert=True)
    # row 1: main board + inverter
    mainboard(-0.155,y-0.022,zc+0.303,mm,display=display); inverter(0.205,y,zc+0.303,mm,disp=inv)
    # row 2: breakers + relays + contactors
    box((0.70,0.008,0.034),(0,y-0.004,zc-0.015),mm.steel,bevel=0.0005)
    x=-0.325
    for p in (3,1,1,2): breaker(x+0.0089*p,y-0.006,zc-0.015,mm,p); x+=0.0178*p+0.003
    for k in range(4): contactor(-0.115+k*0.062,y-0.006,zc-0.015,mm)
    contactor(0.150,y-0.006,zc-0.015,mm); 
    rl=mat('rl','#d7dde2',0,0.1,trans=0.55)
    for k in range(5): box((0.024,0.060,0.034),(0.215+k*0.0285,y-0.040,zc-0.005),rl,bevel=0.0015); box((0.024,0.030,0.070),(0.215+k*0.0285,y-0.015,zc-0.015),mm.dark,bevel=0.0015); 
    # row 3: transformer, supply, terminals
    tr=mat('trafo','#4a4f55',0.9,0.5,var=0.1); box((0.105,0.085,0.10),(-0.27,y-0.045,zc-0.305),tr,bevel=0.002); box((0.060,0.105,0.070),(-0.27,y-0.055,zc-0.305),mat('coil','#8a4a1e',0,0.4),bevel=0.008)
    box((0.055,0.10,0.12),(-0.165,y-0.05,zc-0.305),mat('psu','#aab1b8',1.0,0.4),bevel=0.002)
    for k in range(9): box((0.040,0.001,0.004),(-0.165,y-0.1005,zc-0.345+k*0.0095),mm.rubber,bevel=0)
    box((0.46,0.008,0.034),(0.115,y-0.004,zc-0.305),mm.steel,bevel=0.0005); terminals(-0.11,0.34,y-0.008,zc-0.305,mm)
    # wires
    wires((-0.25,zc+0.205),(-0.25,zc+0.150),18,0.0078,y-0.030,mm,out=0.022,seed=2); wires((-0.07,zc+0.205),(-0.07,zc+0.150),14,0.0078,y-0.030,mm,out=0.022,seed=3)
    wires((0.205,zc+0.170),(0.205,zc+0.145),6,0.017,y-0.060,mm,out=0.02,r=0.0034,cols=('#1e1f22','#c22a22','#2a9d50','#1f57c4'),seed=4)
    wires((-0.02,zc+0.030),(-0.02,zc+0.112),12,0.0205,y-0.055,mm,out=0.022,r=0.0026,seed=5); wires((-0.02,zc-0.062),(-0.02,zc-0.142),12,0.0205,y-0.055,mm,out=0.022,r=0.0026,seed=6)
    wires((-0.255,zc+0.030),(-0.255,zc+0.112),6,0.0185,y-0.052,mm,out=0.02,r=0.0026,cols=('#1e1f22','#c22a22','#1f57c4'),seed=7); wires((-0.255,zc-0.058),(-0.255,zc-0.142),6,0.0185,y-0.052,mm,out=0.02,r=0.0026,seed=8)
    wires((0.27,zc+0.022),(0.27,zc+0.112),9,0.0135,y-0.030,mm,out=0.03,seed=9); wires((0.27,zc-0.052),(0.27,zc-0.142),9,0.0135,y-0.030,mm,out=0.03,seed=10)
    wires((0.115,zc-0.278),(0.115,zc-0.190),44,0.0100,y-0.034,mm,out=0.016,seed=11); wires((0.115,zc-0.332),(0.115,zc-0.418),44,0.0100,y-0.034,mm,out=0.016,seed=12)
