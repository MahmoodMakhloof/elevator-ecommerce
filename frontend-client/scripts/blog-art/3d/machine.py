import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from paths import *
from kit import *

def sheave(x,y,z,r,w,grooves,m,mh,ring):
    """Traction sheave, axis along Y, grooved rim."""
    prof=[]; h=w/2; g=w/(grooves+0.6); 
    rim=r; inner=r*0.80
    pts=[(inner,-h),(rim,-h)]
    y0=-g*(grooves-1)/2
    for k in range(grooves):
        c=y0+k*g; pts+=[(rim,c-g*0.36),(rim-0.012,c-g*0.14),(rim-0.012,c+g*0.14),(rim,c+g*0.36)]
    pts+=[(rim,h),(inner,h)]
    lathe(pts,(x,y,z),'Y',ring,n=128,name='rim')
    lathe([(0.035,-h*0.45),(inner+0.004,-h*0.45),(inner+0.004,h*0.45),(0.035,h*0.45)],(x,y,z),'Y',m,n=96,name='web')
    for k in range(6):
        a=2*math.pi*(k+0.5)/6; rr=inner*0.62
        cyl(inner*0.17,h*0.95+0.002,(x+rr*math.cos(a),y,z+rr*math.sin(a)),'Y',mh,bevel=0.002,n=40,name='hole')
    cyl(0.058,w*1.05,(x,y,z),'Y',m,name='hub'); bolts((x,y-w*0.54,z),'Y',0.042,6,MM.dsteel,0.006,0.008)
    cyl(0.026,w*1.3,(x,y-0.01,z),'Y',MM.steel,name='shaft')
    return y0,g

def ropes(x,y,z,r,y0,g,n,m,left=-1.6,right=-1.6,rr=0.0052,xr=None):
    for k in range(n):
        yy=y+y0+k*g; pts=[(x-r,yy,left)]
        for i in range(0,33):
            a=math.pi-math.pi*i/32; pts.append((x+(r-0.004)*math.cos(a),yy,z+(r-0.004)*math.sin(a)))
        pts.append((x+r if xr is None else xr,yy,right)); tube(pts,rr,m,name='rope',res=5)

def motor(x0,x1,y,z,r,m,mm):
    """finned motor, axis along X from x0 (drive side) to x1 (fan side)."""
    L=x1-x0; cyl(r*0.90,L*0.80,(x0+L*0.42,y,z),'X',m,name='stator')
    for k in range(36):
        a=2*math.pi*k/36
        if 60<math.degrees(a)<120: continue
        f=box((L*0.66,0.005,0.026),(x0+L*0.42,y+math.cos(a)*r*0.96,z+math.sin(a)*r*0.96),m,bevel=0.0012,rot=(a-math.pi/2,0,0),name='fin',seg=1)
    cyl(r*0.99,L*0.07,(x0+L*0.045,y,z),'X',m,name='bellA'); bolts((x0+L*0.0,y,z),'X',r*0.86,8,mm.dsteel,0.0075,0.012)
    cyl(r*0.99,L*0.07,(x0+L*0.80,y,z),'X',m,name='bellB')
    lathe([(0,0),(r*0.80,0),(r*0.96,L*-0.05),(r*0.96,-L*0.17),(0,-L*0.17)],(x1,y,z),'X',mm.dark,n=72,name='fan')
    for k in range(5): lathe([(r*(0.18+0.14*k),0.0008),(r*(0.23+0.14*k),0.0008),(r*(0.23+0.14*k),-0.002),(r*(0.18+0.14*k),-0.002)],(x1+0.0012,y,z),'X',mm.rubber,n=60,name='grille')
    box((L*0.34,r*0.95,0.085),(x0+L*0.42,y,z+r*0.99),m,bevel=0.010,name='tbox'); box((L*0.36,r*1.0,0.012),(x0+L*0.42,y,z+r*0.99+0.047),m,bevel=0.004,name='tlid')
    for s in (-1,1): cyl(0.012,0.03,(x0+L*0.42+s*L*0.08,y-r*0.50,z+r*0.97),'Y',mm.rubber,name='gland')
    for s in (-1,1):
        for q in (0.16,0.68): box((0.07,0.05,0.05),(x0+L*q,y+s*r*0.62,z-r*0.86),m,bevel=0.006,name='foot')

def brake(x,y,z,mm,r=0.105,w=0.085):
    cyl(r,w,(x,y,z),'X',mm.steel,bevel=0.004,name='drum')
    for s in (-1,1):
        box((w*0.72,0.030,0.30),(x,y+s*(r+0.034),z+0.02),mm.dark,bevel=0.007,name='arm')
        lathe([(r+0.002,-w*0.36),(r+0.018,-w*0.36),(r+0.018,w*0.36),(r+0.002,w*0.36)],(x,y,z),'X',mm.rubber,n=64,name='lining') if s==1 else None
        cyl(0.010,0.05,(x,y+s*(r+0.034),z-0.125),'X',mm.steel,name='pin')
    box((w*0.95,2*r+0.03,0.10),(x,y,z+r+0.105),mm.dark,bevel=0.010,name='magnet')
    tube([(x+0.02,y-r-0.12,z+0.155),(x+0.02,y+r+0.12,z+0.155)],0.007,mm.steel,name='rod')
    for s in (-1,1):
        for k in range(7): lathe([(0.013,0),(0.0165,0.0018),(0.013,0.0036)],(x+0.02,y+s*(r+0.062+k*0.0062),z+0.155),'Y',mm.yellow,n=24,name='spring')
        cyl(0.013,0.010,(x+0.02,y+s*(r+0.112),z+0.155),'Y',mm.steel,bevel=0.001,n=6,name='nut')

def beams(x0,x1,ys,z,mm,h=0.14,b=0.075,t=0.009):
    L=x1-x0; cx=(x0+x1)/2
    for y in ys:
        box((L,b,t),(cx,y,z+h/2-t/2),mm.navy,bevel=0.002,name='fl'); box((L,b,t),(cx,y,z-h/2+t/2),mm.navy,bevel=0.002,name='fl'); box((L,t*0.8,h-2*t),(cx,y,z),mm.navy,bevel=0.001,name='web')

def geared(mm,X=0,Y=0,Z=0,paint=None):
    global MM; MM=mm; p=paint or mm.blue
    zc=Z+0.47
    # frame
    beams(X-0.62,X+0.86,(Y-0.17,Y+0.17),Z+0.07,mm)
    for xx in (-0.52,0.05,0.62): box((0.08,0.42,0.012),(X+xx,Y,Z+0.147),mm.navy,bevel=0.002)
    for xx in (-0.56,0.80):
        for yy in (-0.17,0.17): cyl(0.045,0.05,(X+xx,Y+yy,Z-0.024),'Z',mm.rubber,name='pad')
    # gearbox: worm on top (motor axis), wheel below
    gx=X-0.20; wz=Z+0.62; oz=Z+0.40
    box((0.36,0.25,0.36),(gx,Y,Z+0.36),p,bevel=0.035,seg=5,name='case')
    cyl(0.185,0.27,(gx,Y,oz),'Y',p,bevel=0.012,name='wheelcase'); 
    cyl(0.150,0.018,(gx,Y-0.140,oz),'Y',p,bevel=0.004,name='cover'); bolts((gx,Y-0.151,oz),'Y',0.133,10,mm.dsteel,0.0085,0.012)
    cyl(0.088,0.46,(gx,Y,wz),'X',p,bevel=0.010,name='wormhouse'); cyl(0.100,0.025,(gx-0.235,Y,wz),'X',p,name='wf1'); cyl(0.105,0.030,(gx+0.225,Y,wz),'X',p,name='wf2')
    bolts((gx-0.252,Y,wz),'X',0.080,6,mm.dsteel,0.008,0.012); cyl(0.045,0.02,(gx-0.255,Y,wz),'X',mm.dsteel)
    for s in (-1,1): box((0.42,0.05,0.035),(gx,Y+s*0.125,Z+0.175),p,bevel=0.006,name='gfoot')
    for s in (-1,1):
        for q in (-0.17,0.17): cyl(0.012,0.016,(gx+q,Y+s*0.128,Z+0.200),'Z',mm.dsteel,bevel=0.001,n=6)
    for k in range(4): box((0.012,0.262,0.20),(gx-0.12+0.08*k,Y,Z+0.30),p,bevel=0.003,name='rib')
    cyl(0.016,0.012,(gx+0.07,Y-0.128,Z+0.245),'Y',mm.steel,name='sightring'); cyl(0.0115,0.014,(gx+0.07,Y-0.129,Z+0.245),'Y',mat('oil','#c98a1b',0,0.05,trans=0.6),name='sight')
    cyl(0.017,0.03,(gx-0.06,Y,Z+0.722),'Z',mm.steel,name='breather')
    # brake + motor on the worm axis
    brake(gx+0.315,Y,wz,mm); cyl(0.030,0.10,(gx+0.27,Y,wz),'X',mm.steel); cyl(0.030,0.06,(gx+0.385,Y,wz),'X',mm.steel)
    motor(gx+0.41,gx+0.98,Y,wz,0.158,p,mm); box((0.42,0.30,0.30),(gx+0.66,Y,Z+0.305),mm.navy,bevel=0.008,name='pedestal')
    # output shaft and sheave to the front
    sy=Y-0.33; y0,g=sheave(gx,sy,oz+0.02,0.29,0.125,5,mm.yellow,mm.dark,mm.steel)
    cyl(0.055,0.16,(gx,Y-0.21,oz+0.02),'Y',mm.dsteel,name='outshaft')
    ropes(gx,sy,oz+0.02,0.29,y0,g,5,mm.rope,left=Z-1.2,right=Z-1.2)
    # nameplate without a brand
    box((0.10,0.003,0.06),(gx+0.62,Y-0.158*0.99,wz+0.03),mm.plate,bevel=0.0015,rot=(R(-12),0,0),name='np')
    return dict(motor=(gx+0.68,Y-0.10,wz+0.17),brake=(gx+0.315,Y-0.12,wz+0.16),gearbox=(gx-0.13,Y-0.13,wz+0.06),sheave=(gx-0.20,sy-0.06,oz+0.16),frame=(X+0.55,Y-0.20,Z+0.07),ropes=(gx-0.29,sy,Z+0.05))

def gearless(mm,X=0,Y=0,Z=0,paint=None):
    global MM; MM=mm; p=paint or mm.blue; zc=Z+0.42; r=0.265
    beams(X-0.42,X+0.42,(Y-0.14,Y+0.16),Z+0.07,mm)
    for xx in (-0.30,0.30): box((0.10,0.40,0.012),(X+xx,Y,Z+0.147),mm.navy,bevel=0.002)
    for xx in (-0.36,0.36):
        for yy in (-0.14,0.16): cyl(0.045,0.05,(X+xx,Y+yy,Z-0.024),'Z',mm.rubber,name='pad')
    lathe([(0,-0.12),(r*0.92,-0.12),(r,-0.10),(r,0.10),(r*0.92,0.12),(0,0.12)],(X,Y+0.02,zc),'Y',p,n=128,name='body',bevel=0.004)
    for k in range(56):
        a=2*math.pi*k/56
        if math.sin(a)<-0.55: continue
        box((0.006,0.17,0.024),(X+math.cos(a)*(r+0.008),Y+0.02,zc+math.sin(a)*(r+0.008)),p,bevel=0.0012,rot=(0,-(a-math.pi/2),0),name='fin',seg=1)
    lathe([(0.10,-0.012),(r*0.80,-0.012),(r*0.84,0),(r*0.80,0.012),(0.10,0.012)],(X,Y-0.110,zc),'Y',p,n=96,name='front',bevel=0.002); bolts((X,Y-0.125,zc),'Y',r*0.74,12,mm.dsteel,0.008,0.012)
    for s in (-1,1):
        box((0.12,0.26,0.20),(X+s*0.255,Y+0.02,Z+0.245),p,bevel=0.018,seg=4,name='foot'); box((0.17,0.30,0.026),(X+s*0.285,Y+0.02,Z+0.166),p,bevel=0.005,name='footplate')
        for q in (-0.10,0.12): cyl(0.013,0.018,(X+s*0.335,Y+q,Z+0.187),'Z',mm.dsteel,bevel=0.001,n=6)
        # brake calipers left and right
        box((0.10,0.13,0.21),(X+s*(r+0.055),Y+0.05,zc+0.055),mm.dark,bevel=0.012,seg=3,name='caliper'); cyl(0.052,0.055,(X+s*(r+0.125),Y+0.05,zc+0.055),'X',mm.dark,name='coil'); bolts((X+s*(r+0.108),Y+0.05,zc+0.055),'X',0.075,4,mm.steel,0.0065,0.012,start=R(45))
        tube([(X+s*(r+0.155),Y+0.05,zc+0.055),(X+s*(r+0.165),Y+0.05,zc+0.055)],0.012,mm.red)
        tube([(X+s*(r+0.055),Y+0.05,zc+0.165),(X+s*(r+0.055),Y+0.05,zc+0.235)],0.008,mm.steel,name='lever'); cyl(0.013,0.05,(X+s*(r+0.055),Y+0.05,zc+0.255),'Z',mm.red,name='knob')
    box((0.17,0.12,0.075),(X,Y+0.04,zc+r+0.045),p,bevel=0.010,name='tbox'); box((0.18,0.13,0.010),(X,Y+0.04,zc+r+0.087),p,bevel=0.003)
    for s in (-1,1): tube([(X+s*0.135,Y-0.045+0.02*math.cos(t),zc+r*0.98+0.028+0.024*math.sin(t)) for t in [2*math.pi*i/24 for i in range(24)]],0.0062,mm.steel,cyclic=True,name='eye')
    sy=Y-0.215; y0,g=sheave(X,sy,zc,0.168,0.135,6,mm.yellow,mm.dark,mm.steel); cyl(0.052,0.10,(X,Y-0.15,zc),'Y',mm.dsteel)
    ropes(X,sy,zc,0.168,y0,g,6,mm.rope,left=Z-1.2,right=Z-1.2,rr=0.0040)
    cyl(0.055,0.05,(X,Y+0.165,zc),'Y',mm.dark,name='encoder')
    return dict(motor=(X+0.05,Y-0.10,zc+r*0.97),brake=(X+r+0.055,Y-0.02,zc+0.12),sheave=(X-0.09,sy-0.07,zc+0.12),frame=(X+0.30,Y-0.18,Z+0.07),ropes=(X-0.168,sy,Z+0.02),encoder=(X,Y+0.19,zc))

def room(mm,holes=(),fl='#b9bdc2'):
    f=mat('floorpaint',fl,0.0,0.38,coat=0.25,bump=0.18,bscale=40,var=0.10,vscale=3)
    box((9,7,0.2),(0,1.2,-0.15),f,bevel=0); 
    box((9,0.2,4.4),(0,2.6,2.0),mm.wall,bevel=0)
    for h in holes: box((h[2],h[3],0.004),(h[0],h[1],-0.0485),mm.rubber,bevel=0)
