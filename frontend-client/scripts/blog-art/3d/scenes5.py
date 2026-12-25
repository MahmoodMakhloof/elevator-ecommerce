import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from paths import *
from scenes4 import *; import scenes; from kit import _obj
scenes.name,scenes.q=(sys.argv+["",""])[-2:] if len(sys.argv)<3 else sys.argv[-2:]

def meter_tex():
    from PIL import Image,ImageDraw,ImageFont
    im=Image.new('RGB',(700,300),(170,186,160)); d=ImageDraw.Draw(im); f=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf',150); g=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',56); d.text((30,55),'04871.6',font=f,fill=(20,30,22)); d.text((560,225),'kWh',font=g,fill=(20,30,22)); p=HERE+'/tex_meter.png'; im.save(p); return p
def electricity():
    s,mm=start(hi=52); world('#dfe5ea','#a9b0b6',0.24); w=mat('elW','#d8d5cc',0,0.9,bump=0.3,bscale=40,var=0.07,vscale=1.8); box((8,0.1,5),(0,0.05,1.5),w,bevel=0); box((8,4,0.1),(0,-1.9,-0.05),mat('elF','#8a8f93',0,0.5,bump=0.2,bscale=30,var=0.1),bevel=0)
    # meter
    x,z=-0.50,1.56; b=mat('mtB','#e7e9ea',0,0.42,bump=0.03); box((0.24,0.085,0.36),(x,-0.0425,z),b,bevel=0.014,seg=4); box((0.20,0.018,0.20),(x,-0.092,z+0.055),mat('mtG','#20262c',0,0.10,coat=1.0),bevel=0.008,seg=3)
    decal(meter_tex(),(0.150,0.064),(x,-0.1015,z+0.085),'Y-',emit=0.75,rough=0.2,name='mtD'); cyl(0.0042,0.003,(x+0.062,-0.1015,z+0.010),'Y',mat('mLed','#ff4030',emit=14),bevel=0,n=20); box((0.10,0.002,0.018),(x-0.02,-0.1012,z+0.010),mm.plate,bevel=0)
    box((0.21,0.012,0.085),(x,-0.090,z-0.125),b,bevel=0.004); cyl(0.0075,0.006,(x,-0.098,z-0.125),'Y',mm.steel,bevel=0.001,n=24)
    # panel with breakers
    X,Zp=0.22,1.545; e=mat('encl','#cfd4d9',0,0.42,coat=0.15,bump=0.12,bscale=420); W,H,D=0.56,0.53,0.13
    box((W,0.004,H),(X,-0.004,Zp),e,bevel=0)
    for q in (-1,1): box((0.004,D,H),(X+q*W/2,-D/2,Zp),e,bevel=0.001); box((W,D,0.004),(X,-D/2,Zp+q*H/2),e,bevel=0.001); box((0.022,0.004,H-0.044),(X+q*(W/2-0.011),-D,Zp),e,bevel=0); box((W,0.004,0.022),(X,-D,Zp+q*(H/2-0.011)),e,bevel=0)
    ph=math.radians(108); dw=W; o=box((dw,0.02,H),(0,0,0),e,bevel=0.003); o.rotation_euler=(0,0,-ph); o.location=(X+W/2-(dw/2)*math.cos(math.pi-ph)*-1 if False else X+W/2+(dw/2)*math.cos(math.pi-ph)*-1*-1*math.cos(0)*0.0+ (dw/2)*0.309,-D-(dw/2)*0.951,Zp)
    for zz in (0.145,-0.085): box((0.46,0.008,0.034),(X,-0.012,Zp+zz),mm.steel,bevel=0.0005)
    xx=X-0.215
    for p in (3,1,1,1,3,2): breaker(xx+0.0089*p,-0.016,Zp+0.145,mm,p); xx+=0.0178*p+0.006
    for k in range(2): contactor(X-0.17+k*0.066,-0.016,Zp-0.085,mm)
    # phase relay with leds
    box((0.036,0.062,0.090),(X-0.005,-0.047,Zp-0.085),mat('brBody','#eceff1',0,0.38),bevel=0.003)
    for k,c in enumerate(('#38d06f','#38d06f','#f2b01e')): cyl(0.0032,0.003,(X-0.005,-0.0795,Zp-0.055-k*0.013),'Y',mat('pl%d'%k,c,emit=9),bevel=0,n=20)
    cyl(0.009,0.006,(X-0.005,-0.080,Zp-0.105),'Y',mm.dark,bevel=0.001,n=28)
    for k in range(3): breaker(X+0.075+k*0.045,-0.016,Zp-0.085,mm,2)
    duct(X-0.24,X+0.24,-0.010,Zp+0.030,mm); duct(X-0.24,X+0.24,-0.010,Zp-0.210,mm)
    wires((X-0.08,Zp+0.100),(X-0.08,Zp+0.055),13,0.0225,-0.052,mm,out=0.02,r=0.0028,cols=('#1e1f22','#c22a22','#1f57c4','#e8c51f'),seed=5); wires((X-0.02,Zp-0.133),(X-0.02,Zp-0.187),13,0.0240,-0.052,mm,out=0.02,r=0.0028,cols=('#1e1f22','#c22a22','#1f57c4','#2a9d50'),seed=6)
    # conduits
    pv=mat('pvc','#b9bfc4',0,0.45,coat=0.2)
    for q in (-0.06,0.06): tube([(x+q,-0.035,z+0.18),(x+q,-0.035,3.2)],0.0145,pv)
    tube([(x+0.12,-0.035,z-0.10),(X-W/2,-0.035,z-0.10)],0.0145,pv); tube([(X+0.10,-0.045,Zp-H/2),(X+0.10,-0.045,0.0)],0.020,pv); tube([(X+0.16,-0.045,Zp-H/2),(X+0.16,-0.045,0.0)],0.014,pv)
    for zz in (2.05,2.5):
        for q in (-0.06,0.06): box((0.045,0.012,0.018),(x+q,-0.045,zz),pv,bevel=0.003)
    quiet(area((-1.2,-2.0,2.7),(0,0,1.4),1.1,56,'#fff2e2')); quiet(area((1.6,-1.7,1.9),(0.1,0,1.45),0.9,26,'#dbe7ff'))
    camera((-0.24,-1.58,1.63),(-0.050,0,1.548),lens=45,fstop=5,focus=(0,-0.08,1.53)); done()

def arch(x,y,z,w,h,t,m):
    pass
def old_building():
    """old stairwell: the lift stands in the open eye of the stairs"""
    s,mm=start(hi=60); world('#e9e3d6','#b8a88e',0.22); w=mat('obW','#d9c7a3',0,0.88,bump=0.3,bscale=26,var=0.10,vscale=1.3); dado=mat('obD','#6b7f6a',0,0.55,coat=0.2,bump=0.2,bscale=30,var=0.08,vscale=2); st=mat('obS','#cbbfa8',0,0.45,coat=0.25,bump=0.25,bscale=40,var=0.12,vscale=5); ir=mat('ironB','#1b1e20',0.7,0.45,bump=0.2,bscale=90); wd=imgmat('wWalnut',TEX+'walnut.webp',0.75,0.0,0.32,coat=0.5)
    Wd,Dp=4.6,4.4; F=3.3
    tile_floor(mm,-Wd/2,Wd/2,-4.2,Dp-1.4,tex='marble',step=0.42,name='obf',scale=0.5,rough=0.16)
    box((Wd+0.2,0.2,9),(0,Dp-1.3,4.5),w,bevel=0); box((0.2,8,9),(-Wd/2-0.1,-0.4,4.5),w,bevel=0); box((0.2,8,9),(Wd/2+0.1,-0.4,4.5),w,bevel=0)
    box((Wd,0.02,1.3),(0,Dp-1.41,0.65),dado,bevel=0); 
    for q in (-1,1): box((0.02,8,1.3),(q*Wd/2,-0.4,0.65),dado,bevel=0)
    a=0.80; X,Y=0.0,1.15   # half size of the lift cage and its centre
    # flights: right side going back, back, left side coming forward
    sw=1.15; n=9; rise=F/(3*n-0)
    def step(x,y,z,dx,dy): box((dx,dy,0.045),(x,y,z),st,bevel=0.006); 
    k=0; run=2*a/n+0.0
    xs=X+a+0.10+sw/2; path=[]
    for i in range(n): k+=1; z=k*rise; y=Y-a-0.05+(i+0.5)*(2*a+0.1)/n; step(xs,y,z,sw,(2*a+0.1)/n+0.03); box((sw,0.02,rise),(xs,y-(2*a+0.1)/n/2,z-rise/2),st,bevel=0); path.append((X+a+0.12,y,z))
    box((sw,sw,0.12),(xs,Y+a+0.05+sw/2,k*rise-0.05),st,bevel=0.006)
    for i in range(n): k+=1; z=k*rise; x=X+a+0.05-(i+0.5)*(2*a+0.1)/n; step(x,Y+a+0.10+sw/2,z,(2*a+0.1)/n+0.03,sw); box((0.02,sw,rise),(x+(2*a+0.1)/n/2,Y+a+0.10+sw/2,z-rise/2),st,bevel=0); path.append((x,Y+a+0.12,z))
    box((sw,sw,0.12),(X-a-0.10-sw/2,Y+a+0.05+sw/2,k*rise-0.05),st,bevel=0.006)
    for i in range(n): k+=1; z=k*rise; y=Y+a+0.05-(i+0.5)*(2*a+0.1)/n; step(X-a-0.10-sw/2,y,z,sw,(2*a+0.1)/n+0.03); box((sw,0.02,rise),(X-a-0.10-sw/2,y+(2*a+0.1)/n/2,z-rise/2),st,bevel=0); path.append((X-a-0.12,y,z))
    box((Wd,1.2,0.16),(0,Y-a-0.65,F),st,bevel=0.006)
    # under-side slabs
    # railing: balusters + wooden rail
    for (x,y,z) in path: tube([(x,y,z),(x,y,z+0.88)],0.0085,ir,res=4)
    for i in range(3): p=path[i*n:(i+1)*n]; tube([(p[0][0],p[0][1],p[0][2]+0.90),(p[-1][0],p[-1][1],p[-1][2]+0.90)],0.024,wd)
    for x in [(-2.2+0.18*i) for i in range(25)]:
        tube([(x,Y-a-1.2,F+0.08),(x,Y-a-1.2,F+0.95)],0.0085,ir,res=4)
    tube([(-Wd/2,Y-a-1.2,F+0.97),(Wd/2,Y-a-1.2,F+0.97)],0.024,wd)
    # the lift: slim steel tower with glass, set in the stairwell eye
    sf=mat('tw','#23272b',0.6,0.34); g=mat('lglass','#e4f1f6',0,0.015,trans=1.0,ior=1.08)
    for sx in (-1,1):
        for sy in (-1,1): box((0.06,0.06,8.5),(X+sx*(a-0.06),Y+sy*(a-0.06),4.25),sf,bevel=0.004)
    for z in (0.03,2.25,F-0.02,F+2.25,2*F):
        for sy in (-1,1): box((2*a-0.12,0.05,0.07),(X,Y+sy*(a-0.06),z),sf,bevel=0.003)
        for sx in (-1,1): box((0.05,2*a-0.12,0.07),(X+sx*(a-0.06),Y,z),sf,bevel=0.003)
    for z0,z1 in ((0.07,2.21),(2.29,F-0.06),(F+0.02,F+2.21),(F+2.29,2*F-0.04)):
        for sx in (-1,1): box((0.010,2*a-0.18,z1-z0),(X+sx*(a-0.06),Y,(z0+z1)/2),g,bevel=0)
        box((2*a-0.18,0.010,z1-z0),(X,Y+(a-0.06),(z0+z1)/2),g,bevel=0)
        if z0>2: box((2*a-0.18,0.010,z1-z0),(X,Y-(a-0.06),(z0+z1)/2),g,bevel=0)
    stl=imgmat('wSteel',TEX+'steel.webp',0.9,1.0,0.30); 
    # cabin at ground floor, landing doors half open
    box((1.22,1.16,0.06),(X,Y+0.02,0.05),imgmat('fGranite',TEX+'granite.webp',1.1,0.0,0.14,coat=0.6),bevel=0.002); box((1.22,0.03,2.1),(X,Y+0.60,1.12),wd,bevel=0.002); 
    for sx in (-1,1): box((0.03,1.16,2.1),(X+sx*0.60,Y+0.02,1.12),wd,bevel=0.002)
    box((1.22,1.16,0.05),(X,Y+0.02,2.19),mm.dark,bevel=0.002); box((0.8,0.7,0.01),(X,Y+0.02,2.158),mat('cabL','#fff0d8',emit=13),bevel=0); quiet(area((X,Y,2.13),(X,Y,0),0.6,20,'#ffe7c4')); box((0.62,0.006,0.9),(X,Y+0.580,1.45),mat('mirror','#f3f6f8',1.0,0.015),bevel=0)
    for sx in (-1,1): box((0.40,0.03,2.1),(X+sx*0.545,Y-a+0.03,1.12),stl,bevel=0.003)
    box((0.10,0.02,0.26),(X+a+0.02,Y-a+0.02,1.12),mm.steel,bevel=0.004); cyl(0.022,0.01,(X+a+0.02,Y-a+0.005,1.12),'Y',mat('ring','#2f9bff',emit=9),bevel=0.001,n=32)
    # window on the landing, lamp
    L=mat('sky2','#fff1d6',emit=6.0); box((1.1,0.02,1.7),(0.0,Dp-1.41,5.4),L,bevel=0)
    for q in (-0.55,-0.18,0.18,0.55): box((0.04,0.05,1.75),(q,Dp-1.43,5.4),wd,bevel=0.002)
    cyl(0.16,0.10,(1.55,-1.0,4.6),'Z',mat('lamp','#ffe3b0',emit=6),bevel=0.02)
    quiet(area((0.2,-2.8,5.2),(0,0.8,1.2),2.2,210,'#ffe6c2')); quiet(area((-1.6,-3.2,2.4),(0.3,1.0,1.4),1.2,60,'#f2ecff')); quiet(area((1.4,2.4,6.6),(0.4,1.2,1.0),1.2,120,'#fff0d2'))
    s.view_settings.exposure=0.32; camera((-0.75,-4.05,1.58),(0.13,0.9,1.72),lens=24,fstop=8,focus=(0,0.4,1.4)); done()

def dumbwaiter():
    s,mm=start(hi=56); world('#f1efe9','#d2cdc4',0.30); tl=mat('kT','#eef0ee',0,0.14,coat=0.6); gr=mat('kG','#c4c1ba',0,0.9); ck=mat('kC','#2f4a43',0,0.42,coat=0.25,bump=0.04); oak=imgmat('oakT',TX('oak'),0.8,0.0,0.36,coat=0.3); stl=imgmat('wSteel',TEX+'steel.webp',0.9,1.0,0.30); br=mat('brass','#c79a4a',1.0,0.24)
    Xo,Zo,w,h=0.42,1.40,0.62,0.80   # hatch centre and size
    box((6,0.02,3.2),(0,0.021,1.6),gr,bevel=0)
    nx,nz=30,30; tw,th=0.20,0.10
    for i in range(-11,14):
        for j in range(9,29):
            x=i*tw+(tw/2 if j%2 else 0); z=j*th+0.05
            if abs(x-Xo)<w/2+0.06+tw/2-0.02 and abs(z-Zo)<h/2+0.06+th/2-0.02:
                continue
            box((tw-0.004,0.010,th-0.004),(x,0.006,z),tl,bevel=0.0016,seg=2)
    box((w+0.32,0.012,h+0.30),(Xo,0.010,Zo),stl,bevel=0.003)
    # stainless surround, sliding shutters, cabin
    fr=0.055
    for q in (-1,1): box((fr,0.05,h+2*fr),(Xo+q*(w/2+fr/2),-0.010,Zo),stl,bevel=0.004); box((w,0.05,fr),(Xo,-0.010,Zo+q*(h/2+fr/2)),stl,bevel=0.004)
    hole=mat('hole','#0d0f11',0,0.9); 
    for o in list(bpy.data.objects): pass
    # recess in front of everything: the car is modelled proud of the wall plane, seen through the frame
    dcar=0.40; 
    # open the wall behind the hatch
    box((w,0.004,h),(Xo,0.0035,Zo),hole,bevel=0); 
    return s,mm,Xo,Zo,w,h,stl,oak,ck,br
def dumbwaiter_full():
    s,mm=start(hi=56); world('#f1efe9','#d2cdc4',0.30); tl=mat('kT','#eef0ee',0,0.14,coat=0.6); gr=mat('kG','#c4c1ba',0,0.9); ck=mat('kC','#2f4a43',0,0.42,coat=0.25,bump=0.04); oak=imgmat('oakT',TX('oak'),0.8,0.0,0.36,coat=0.3); stl=imgmat('wSteel',TEX+'steel.webp',0.9,1.0,0.30); br=mat('brass','#c79a4a',1.0,0.24)
    Xo,Zo,w,h=0.40,1.38,0.62,0.78; T=0.12
    # wall with a real opening
    for q in (-1,1): L=3.0-w/2; box((L,T,3.0),(Xo+q*(w/2+L/2),T/2+0.012,1.5),gr,bevel=0)
    box((w,T,Zo-h/2),(Xo,T/2+0.012,(Zo-h/2)/2),gr,bevel=0); box((w,T,3.0-Zo-h/2),(Xo,T/2+0.012,(3.0+Zo+h/2)/2),gr,bevel=0)
    tw,th=0.20,0.10; fr=0.055
    for i in range(-13,14):
        for j in range(9,29):
            x0,x1=i*tw+(tw/2 if j%2 else 0)-tw/2,i*tw+(tw/2 if j%2 else 0)+tw/2; z=j*th+0.05; ox0,ox1=Xo-w/2-fr+0.01,Xo+w/2+fr-0.01
            if z+th/2>Zo-h/2-fr+0.01 and z-th/2<Zo+h/2+fr-0.01 and x1>ox0 and x0<ox1:
                for a,b in ((x0,min(x1,ox0)),(max(x0,ox1),x1)):
                    if b-a>0.02: box((b-a-0.004,0.010,th-0.004),((a+b)/2,0.006,z),tl,bevel=0.0016)
                continue
            box((tw-0.004,0.010,th-0.004),((x0+x1)/2,0.006,z),tl,bevel=0.0016)
    for q in (-1,1): box((fr,0.05,h+2*fr),(Xo+q*(w/2+fr/2),-0.008,Zo),stl,bevel=0.004); box((w,0.05,fr),(Xo,-0.008,Zo+q*(h/2+fr/2)),stl,bevel=0.004)
    box((w+2*fr,0.05,0.115),(Xo,-0.008,Zo+h/2+fr+0.052),stl,bevel=0.004); sb=box((6,0.02,3.4),(0.3,-3.7,1.7),mat('soft','#fbf6ee',emit=0.95),bevel=0); sb.visible_camera=False
    # rise-and-fall shutters, open
    box((w-0.01,0.018,h*0.30),(Xo,0.050,Zo+h/2-h*0.12),stl,bevel=0.002); box((w-0.01,0.018,h*0.16),(Xo,0.050,Zo-h/2+h*0.02),stl,bevel=0.002); box((0.16,0.022,0.012),(Xo,0.032,Zo+h/2-h*0.24),mm.steel,bevel=0.004)
    # car with a middle shelf
    d=0.62; y0=0.15; zz0,zz1=Zo-h/2-0.02,Zo+h/2+0.06
    box((w-0.02,d,0.012),(Xo,y0+d/2,zz0+0.03),stl,bevel=0.001); box((w-0.02,d,0.012),(Xo,y0+d/2,zz1),stl,bevel=0.001); box((w-0.02,0.010,zz1-zz0),(Xo,y0+d,(zz0+zz1)/2),stl,bevel=0)
    for q in (-1,1): box((0.010,d,zz1-zz0),(Xo+q*(w/2-0.012),y0+d/2,(zz0+zz1)/2),stl,bevel=0)
    zs=zz0+0.40; box((w-0.03,d-0.02,0.010),(Xo,y0+d/2,zs),stl,bevel=0.001); box((0.36,0.03,0.008),(Xo,y0+0.06,zz1-0.012),mat('carL2','#fff1da',emit=16),bevel=0); quiet(area((Xo,y0+0.10,zz1-0.03),(Xo,y0+0.3,zz0),0.35,5.5,'#ffeccd'))
    # dishes
    pc=mat('porc','#f6f5f1',0,0.12,coat=0.8)
    def plate_(x,y,z,r=0.125,k=1):
        for i in range(k): lathe([(0,0),(r*0.60,0),(r,0.018),(r,0.021),(r*0.62,0.0045),(0,0.0045)],(x,y,z+i*0.0085),'Z',pc,n=72)
    plate_(Xo-0.12,y0+0.20,zz0+0.037,0.120,6); 
    lathe([(0,0.004),(0.135,0.004),(0.150,0.010),(0.150,0.013),(0,0.013)],(Xo+0.13,y0+0.22,zz0+0.034),'Z',mm.steel); lathe([(0.125*math.sin(R(a)),0.012+0.105*math.cos(R(a))) for a in range(90,-1,-6)]+[(0,0.113),(0,0.110)]+[(0.122*math.sin(R(a)),0.012+0.102*math.cos(R(a))) for a in range(4,91,6)],(Xo+0.13,y0+0.22,zz0+0.036),'Z',mat('cloche','#e3e7ea',1.0,0.07),n=96); lathe([(0,0),(0.010,0),(0.007,0.010),(0.013,0.020),(0,0.026)],(Xo+0.13,y0+0.22,zz0+0.150),'Z',br,n=36)
    plate_(Xo+0.10,y0+0.22,zs+0.006,0.110,1); lathe([(0,0.0),(0.045,0.0),(0.085,0.060),(0.082,0.060),(0.043,0.004),(0,0.004)],(Xo+0.10,y0+0.22,zs+0.012),'Z',pc,n=72); cyl(0.074,0.002,(Xo+0.10,y0+0.22,zs+0.058),'Z',mat('soup','#d07a22',0,0.2,coat=0.8),bevel=0)
    gl=mat('dglass','#eaf4f6',0,0.02,trans=1.0,ior=1.45)
    for q in (-0.17,-0.09): lathe([(0,0),(0.030,0),(0.036,0.105),(0.0335,0.105),(0.0275,0.006),(0,0.006)],(Xo+q,y0+0.17,zs+0.006),'Z',gl,n=48)
    # call panel
    X=Xo+w/2+0.20; box((0.085,0.012,0.20),(X,-0.006,Zo-0.02),stl,bevel=0.004)
    for k,z in enumerate((0.045,-0.005,-0.055)): cyl(0.0165,0.009,(X,-0.015,Zo-0.02+z),'Y',mm.steel,bevel=0.0012,n=40); lathe([(0.0170,-0.005),(0.0200,-0.005),(0.0200,0.005),(0.0170,0.005)],(X,-0.0155,Zo-0.02+z),'Y',mat('ring','#2f9bff',emit=9) if k==1 else mm.alu,n=48)
    # worktop and cabinets below, shelf on the left
    box((6.2,0.64,0.040),(0,-0.32,0.90),imgmat('fMarble',TEX+'marble.webp',0.7,0.0,0.10,coat=0.6),bevel=0.003); 
    for k in range(-4,5): box((0.596,0.022,0.72),(k*0.60+0.3,-0.600,0.505),ck,bevel=0.004); tube([(k*0.60+0.12,-0.632,0.78),(k*0.60+0.48,-0.632,0.78)],0.0065,br)
    box((1.05,0.22,0.032),(-0.62,-0.11,1.62),oak,bevel=0.004)
    for k,(r,hh,c) in enumerate(((0.050,0.15,'#d9a066'),(0.050,0.19,'#8a5a36'),(0.050,0.12,'#e2cda0'))): lathe([(0,0),(r,0),(r,hh),(r-0.003,hh),(r-0.003,0.004),(0,0.004)],(-0.98+k*0.13,-0.11,1.636),'Z',gl,n=48); cyl(r-0.005,hh*0.7,(-0.98+k*0.13,-0.11,1.640+hh*0.35),'Z',mat('sp'+c,c,0,0.9,bump=0.7,bscale=120),bevel=0.002); cyl(r+0.002,0.018,(-0.98+k*0.13,-0.11,1.636+hh+0.007),'Z',oak,bevel=0.003)
    plate_(-0.38,-0.11,1.638,0.095,7); lathe([(0,0),(0.030,0),(0.040,0.075),(0.037,0.075),(0.028,0.004),(0,0.004)],(-0.20,-0.11,1.638),'Z',pc,n=48)
    # chopping board, bowl with lemons
    box((0.36,0.025,0.26),(-0.72,-0.045,1.055),oak,bevel=0.008,rot=(R(-8),0,0)); lathe([(0,0),(0.06,0),(0.14,0.075),(0.136,0.076),(0.056,0.005),(0,0.005)],(-0.28,-0.30,0.921),'Z',mat('bowlG','#35564d',0,0.2,coat=0.7),n=72)
    le=mat('lemon','#e9c22a',0,0.42,bump=0.2,bscale=220)
    for x,y,z in ((-0.33,-0.30,0.985),(-0.25,-0.33,0.985),(-0.27,-0.25,0.990),(-0.29,-0.29,1.035)): o=lathe([(0.034*math.sin(R(a)),-0.040*math.cos(R(a))) for a in range(0,181,12)],(x,y,z),'Z',le,n=36); o.rotation_euler=(random.uniform(0.6,1.6),random.uniform(0,3),0)
    # light
    quiet(area((-1.0,-2.2,2.6),(0.1,0,1.2),1.6,75,'#fff0da')); quiet(area((1.9,-1.9,2.0),(0.3,0,1.2),1.0,30,'#e3edff')); box((1.05,0.02,0.010),(-0.62,-0.02,1.600),mat('ucl','#ffe2b4',emit=9),bevel=0)
    s.view_settings.exposure=0.28; camera((-0.42,-2.05,1.56),(0.13,0,1.28),lens=31,fstop=4.5,focus=(0.35,0.0,1.35)); done()

if __name__=='__main__': globals()[scenes.name]()
