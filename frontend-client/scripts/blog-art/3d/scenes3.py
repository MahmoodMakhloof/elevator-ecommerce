import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from paths import *
from scenes2 import *; import scenes
scenes.name,scenes.q=(sys.argv+["",""])[-2:] if len(sys.argv)<3 else sys.argv[-2:]

# ---------------------------------------------------------------- home lift
def home_elevator():
    s,mm=start(hi=64); world('#eef4fb','#d5dbe2',0.55); oak=imgmat('oakT',TX('oak'),0.8,0.0,0.36,coat=0.3); w=mat('villaW','#efe9df',0,0.85,bump=0.12,bscale=60); bl=mat('blk','#17191c',0.6,0.35)
    # floor planks
    boards(-3.45,3.6,-3.8,2.4)
    box((9,0.1,6.2),(0,2.45,3.0),w,bevel=0); box((0.1,7,6.2),(-3.5,-0.6,3.0),w,bevel=0)
    # upper floor slab with an opening for the stairs and the lift
    sl=mat('slab','#f6f3ee',0,0.8); Z=2.95; box((3.1,3.2,0.26),(2.9,0.9,Z),sl,bevel=0.004); box((0.95,0.9,0.26),(0.87,2.02,Z),sl,bevel=0.004)
    # glass lift: steel frame 1.15 x 1.15
    X,Y=0.78,0.95; a=0.57
    for sx in (-1,1):
        for sy in (-1,1): box((0.05,0.05,5.8),(X+sx*a,Y+sy*a,2.9),bl,bevel=0.004)
    for z in (0.03,1.45,2.72,3.12,4.5,5.6):
        for sy in (-1,1): box((2*a,0.045,0.05),(X,Y+sy*a,z),bl,bevel=0.003)
        for sx in (-1,1): box((0.045,2*a,0.05),(X+sx*a,Y,z),bl,bevel=0.003)
    g=mat('lglass','#e4f1f6',0,0.015,trans=1.0,ior=1.08)
    for z0,z1 in ((0.06,1.42),(1.48,2.69),(3.15,4.47)):
        for sx in (-1,1): box((0.010,2*a-0.05,z1-z0),(X+sx*a,Y,(z0+z1)/2),g,bevel=0)
        box((2*a-0.05,0.010,z1-z0),(X,Y+a,(z0+z1)/2),g,bevel=0)
    for z0,z1 in ((0.06,2.10),(3.15,4.47)): box((2*a-0.05,0.010,z1-z0),(X,Y-a,(z0+z1)/2),g,bevel=0)
    box((0.03,0.035,0.42),(X+0.38,Y-a-0.03,1.08),mm.steel,bevel=0.006)
    # cabin on the ground floor
    wn=imgmat('wWalnut',TEX+'walnut.webp',0.75,0.0,0.32,coat=0.5); box((0.98,0.98,0.06),(X,Y,0.07),wn,bevel=0.003); box((0.98,0.98,0.07),(X,Y,2.22),mat('cabTop','#f4f1ea',0,0.4),bevel=0.004); box((0.03,0.94,2.08),(X+0.48,Y,1.14),wn,bevel=0.002)
    for sx in (-1,1):
        for sy in (-1,1): box((0.028,0.028,2.1),(X+sx*0.475,Y+sy*0.475,1.14),mm.steel,bevel=0.002)
    box((0.62,0.62,0.006),(X,Y,2.182),mat('cabL','#fff0d8',emit=13),bevel=0); quiet(area((X,Y,2.15),(X,Y,0),0.6,16,'#ffeccc')); tube([(X+0.44,Y-0.35,0.95),(X+0.44,Y+0.35,0.95)],0.016,mm.steel)
    box((0.012,0.15,0.40),(X+0.462,Y-0.28,1.25),mm.steel,bevel=0.003)
    for k in range(3): cyl(0.016,0.01,(X+0.452,Y-0.28,1.33-k*0.075),'X',mat('ring','#2f9bff',emit=9) if k==1 else mm.alu,bevel=0.001,n=32)
    # staircase along the back wall, floating oak treads, glass balustrade
    n=15
    for k in range(n):
        x=-2.95+k*0.232; z=(k+1)*(Z+0.13)/(n+1); box((0.30,0.95,0.065),(x,1.92,z-0.03),oak,bevel=0.004)
    d=Vector((n*0.232,0,Z+0.13)); 
    tube([(-3.05,1.44,1.05),(-3.05+n*0.232,1.44,1.05+(Z+0.13)*n/(n+1))],0.021,oak)
    for k in range(0,n,2): x=-2.95+k*0.232; z=(k+1)*(Z+0.13)/(n+1); tube([(x,1.44,z-0.02),(x,1.44,z+0.94)],0.008,bl)
    # window on the left, plant, light
    L=mat('sky','#e9f2ff',emit=4.2); box((0.02,2.3,2.3),(-3.44,-1.4,1.45),L,bevel=0)
    for q in (-1.15,0,1.15): box((0.06,0.05,2.35),(-3.42,-1.4+q,1.45),bl,bevel=0.002)
    for q in (-1.15,1.15): box((0.06,2.35,0.05),(-3.42,-1.4,1.45+q),bl,bevel=0.002)
    plant((1.98,-0.02,0),1.15); quiet(area((-3.2,-1.4,1.6),(0.5,0.8,0.8),2.0,150,'#eaf2ff')); area((0.8,-2.6,2.7),(0.4,0.9,1.0),2.0,70,'#fff2e0'); quiet(area((-0.8,0.2,5.4),(-0.8,1.6,1.0),1.5,70,'#fff2e0'))
    s.view_settings.exposure=0.30; camera((-1.05,-3.55,1.50),(0.12,0.9,1.32),lens=25,fstop=7,focus=(0.7,0.5,1.2)); done()

# ---------------------------------------------------------------- renovation: the same cabin before and after
def cab_old():
    s,mm=start(hi=60); world('#e8ecef','#b9bcb8',0.22)
    lam=mat('lam','#8c7b58',0,0.55,bump=0.25,bscale=30,var=0.22,vscale=3.2); st=mat('oldst','#8b8a80',0.75,0.52,bump=0.35,bscale=50,var=0.22,vscale=4)
    interior(mm,back='steel',floor='granite',rail=False,mirror=False,lit=None,ceil='none',copkw=dict(display='3',alarm=False))
    for o in bpy.data.objects:
        if o.type=='MESH' and o.data.materials and o.data.materials[0]:
            n=o.data.materials[0].name
            if n=='wSteel': o.data.materials[0]=lam if o.location.y<1.4 or abs(o.location.x)<0.65 else lam
            if n=='fGranite': o.data.materials[0]=mat('lino','#5e5a4d',0,0.6,bump=0.3,bscale=20,var=0.25,vscale=4)
        if o.type=='LIGHT' and o.data.type=='AREA': o.data.energy=15; o.data.color=col('#e6f0d2')[:3]
        if o.name.startswith('cop'): o.data.materials[0]=st
    lobby_behind(mm); box((0.10,1.15,0.05),(0.0,0.72,2.262),mm.white,bevel=0.004); box((0.034,1.05,0.034),(0,0.72,2.225),mat('tubeO','#eefadf',emit=12),bevel=0.006)
    tube([(-0.60,1.39,0.90),(0.60,1.39,0.90)],0.014,st)
    for q in (-0.5,0.5): tube([(q,1.39,0.90),(q,1.45,0.90)],0.010,st)
    # scratches, a poster ghost and a loose panel
    k=mat('scr','#cfc4a4',0,0.8); random.seed(4)
    for _ in range(26): x=random.uniform(-0.55,0.62); z=random.uniform(0.5,1.7); L=random.uniform(0.03,0.16); a=random.uniform(-0.6,0.6); box((L,0.0012,0.0016),(x,1.4492,z),k,bevel=0,rot=(0,a,0))
    box((0.24,0.001,0.32),(0.30,1.4494,1.52),mat('ghost','#a4946f',0,0.6),bevel=0); 
    for q in (-1,1): box((0.05,0.0014,0.012),(0.30+q*0.10,1.449,1.52+0.15),mat('tapeO','#d9cfae',0,0.4),bevel=0,rot=(0,q*0.7,0))
    camera((0.50,-0.20,1.33),(-0.15,1.0,1.33),lens=17.5,shift=(0,-0.015)); done()

# ---------------------------------------------------------------- panoramic lift on a building
def external_panoramic():
    s,mm=start(hi=60); world('#24406e','#e9a86a',0.55); st=mat('stone','#c9bba3',0,0.8,bump=0.25,bscale=22,var=0.07,vscale=2); fr=mat('fr','#22262b',0.7,0.35); sf=mat('sf','#b9c2cb',0.9,0.32); g=mat('pglass','#cfe4ee',0,0.02,trans=1.0,ior=1.10); lit=mat('winLit','#ffcf8a',emit=2.6); dk=mat('winDk','#1b2738',0,0.05,coat=1.0); F=3.1
    n=6
    for f in range(n):
        z=f*F
        for k in range(-4,4):
            x=1.35+k*2.05+1.02
            if -1.1<x<1.1: continue
            box((1.25,0.06,1.75),(x,0.16,z+1.55),lit if (f*7+k*5)%4==1 else dk,bevel=0)
            for q in (-0.62,0,0.62): box((0.05,0.10,1.80),(x+q,0.12,z+1.55),fr,bevel=0.003)
            box((1.40,0.16,0.10),(x,0.02,z+0.62),mm.white,bevel=0.004)
        box((18,0.18,0.30),(0,-0.02,z+F-0.02),mm.white if f%6==5 else st,bevel=0.01)
    for f in range(n):
        z=f*F
        for k in range(-5,6):
            x=k*2.05+(0.33 if k>=0 else -0.33)
    # wall pieces around windows: one slab behind, piers in front
    box((18,0.3,n*F+1),(0,0.42,n*F/2),st,bevel=0)
    for k in range(-5,5):
        x=1.35+k*2.05; 
        if abs(x)>1.15: box((0.78,0.30,n*F),(x,0.10,n*F/2),st,bevel=0.004)
    # glass shaft 2.1 wide, 1.6 deep
    w,d=1.02,1.55
    for sx in (-1,1):
        for y in (0,-d): box((0.13,0.13,n*F+0.6),(sx*w,y-0.03,(n*F+0.6)/2),sf,bevel=0.006)
        box((0.02,0.03,n*F),(sx*(w-0.10),-0.06,n*F/2),mat('strip','#ffe2b8',emit=7),bevel=0)
    for f in range(2*n+1):
        z=f*F/2; t=0.10 if f%2 else 0.20
        box((2*w,0.10,t),(0,-d-0.03,z+0.05),sf,bevel=0.004)
        for sx in (-1,1): box((0.10,d,t),(sx*w,-d/2-0.03,z+0.05),sf,bevel=0.004)
    for f in range(2*n):
        z=f*F/2+0.12; h=F/2-0.14
        box((2*w-0.13,0.012,h),(0,-d-0.03,z+h/2),g,bevel=0)
        for sx in (-1,1): box((0.012,d-0.13,h),(sx*w,-d/2-0.03,z+h/2),g,bevel=0)
    # car
    cz=2*F+0.25; wn=imgmat('wWalnut',TEX+'walnut.webp',0.75,0.0,0.32,coat=0.5)
    box((1.60,1.20,0.16),(0,-0.80,cz),mm.dsteel,bevel=0.01); box((1.60,1.20,0.22),(0,-0.80,cz+2.45),mm.dsteel,bevel=0.01); box((1.50,0.04,2.3),(0,-0.22,cz+1.25),wn,bevel=0); box((1.3,0.95,0.02),(0,-0.80,cz+2.32),mat('carL','#fff0d2',emit=20),bevel=0); quiet(area((0,-0.8,cz+2.28),(0,-0.8,cz),1.1,75,'#ffe9c4'))
    for sx in (-1,1): box((0.05,0.05,2.3),(sx*0.77,-1.37,cz+1.25),mm.steel,bevel=0.003)
    tube([(-0.7,-1.33,cz+1.0),(0.7,-1.33,cz+1.0)],0.022,mm.steel)
    for sx in (-1,1): box((0.09,0.09,n*F),(sx*0.88,-0.55,n*F/2),mm.steel,bevel=0.003)
    for k in range(4): tube([(-0.12+k*0.08,-0.55,cz+2.5),(-0.12+k*0.08,-0.55,n*F)],0.010,mm.rope)
    # ground
    box((30,14,0.1),(0,-6.6,-0.08),mat('pave','#5b5f66',0,0.35,bump=0.2,bscale=10,var=0.12,vscale=1.2),bevel=0)
    quiet(area((-7,-10,9),(0,0,7),5,900,'#ffcf9e')); quiet(area((8,-9,12),(0,0,8),6,520,'#7fa8ff'))
    s.view_settings.exposure=0.45; camera((-4.6,-9.4,3.1),(0.55,0,6.9),lens=31); done()

# ---------------------------------------------------------------- hydraulic unit
def hyd_unit(mm,x=0,y=0,z=0):
    t=mat('tank','#23507f',0,0.4,coat=0.4,bump=0.1,bscale=300,var=0.05)
    box((0.78,0.48,0.62),(x,y,z+0.40),t,bevel=0.012,seg=3); box((0.82,0.52,0.022),(x,y,z+0.72),t,bevel=0.005); box((0.70,0.012,0.10),(x,y-0.243,z+0.18),t,bevel=0.004)
    for sx in (-1,1):
        for sy in (-1,1): cyl(0.032,0.09,(x+sx*0.32,y+sy*0.17,z+0.045),'Z',mm.rubber,bevel=0.004)
    # level gauge
    box((0.034,0.012,0.17),(x-0.29,y-0.246,z+0.43),mm.steel,bevel=0.004); box((0.018,0.006,0.13),(x-0.29,y-0.254,z+0.43),mat('oilG','#d08a16',0,0.08,emit=0.35),bevel=0.002)
    # motor lying on the lid
    with G() as g: motor(-0.24,0.24,0,0,0.115,mm.grey,mm)
    g.place((x-0.14,y+0.03,z+0.855))
    # valve block with solenoids and gauge
    al=mm.alu; box((0.17,0.15,0.17),(x+0.245,y+0.0,z+0.82),al,bevel=0.005)
    for k in range(3):
        cyl(0.024,0.075,(x+0.185+k*0.060,y-0.02,z+0.945),'Z',mm.dark,bevel=0.004,n=40); box((0.034,0.034,0.030),(x+0.185+k*0.060,y-0.02,z+0.995),mat('conB','#1b1d21',0,0.5),bevel=0.004)
    cyl(0.045,0.030,(x+0.245,y-0.094,z+0.845),'Y',mm.steel,bevel=0.003); decal(gauge(),(0.078,0.078),(x+0.245,y-0.1102,z+0.845),'Y-',rough=0.2,name='gg'); cyl(0.014,0.05,(x+0.310,y-0.095,z+0.775),'Y',mm.red,bevel=0.003); lathe([(0.0215,-0.005),(0.028,-0.005),(0.028,0.005),(0.0215,0.005)],(x+0.310,y-0.122,z+0.775),'Y',mm.red,n=40)
    return (x+0.335,y,z+0.80)
def gauge():
    from PIL import Image,ImageDraw,ImageFont
    im=Image.new('RGB',(400,400),(250,250,248)); d=ImageDraw.Draw(im); f=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',34)
    for i in range(31):
        a=R(225-i*9); r0,r1=182,(150 if i%5==0 else 166); d.line([(200+r0*math.cos(a),200-r0*math.sin(a)),(200+r1*math.cos(a),200-r1*math.sin(a))],fill=(20,24,30),width=6 if i%5==0 else 3)
        if i%5==0: d.text((200+118*math.cos(a),200-118*math.sin(a)),str(i*2),font=f,fill=(20,24,30),anchor='mm')
    d.text((200,285),'bar',font=f,fill=(20,24,30),anchor='mm'); a=R(225-13*9); d.line([(200,200),(200+140*math.cos(a),200-140*math.sin(a))],fill=(200,30,24),width=11); d.ellipse([180,180,220,220],fill=(20,24,30))
    p=HERE+'/tex_gauge.png'; im.save(p); return p
def hydraulic():
    s,mm=start(hi=48); world('#cfd8e4','#8b97a6',0.20); machine_room(mm,(),cabs=(1.25,2.2),winx=-1.3,yellow=True)
    p=hyd_unit(mm,-0.42,0.0,-0.05)
    # cylinder in its frame
    X=0.62; Y=0.25; cr=mat('chrome2','#e6eaee',1.0,0.06); cyl(0.082,1.55,(X,Y,0.72),'Z',mm.navy,bevel=0.004); cyl(0.098,0.05,(X,Y,1.50),'Z',mm.dsteel,bevel=0.005); cyl(0.058,1.5,(X,Y,2.24),'Z',cr,bevel=0); box((0.36,0.36,0.03),(X,Y,-0.03),mm.dsteel,bevel=0.004); bolts((X,Y,1.53),'Z',0.082,8,mm.steel,0.007,0.010)
    for zz in (0.35,1.05): box((0.24,0.05,0.06),(X,Y+0.10,zz),mm.navy,bevel=0.004)
    for q in (-1,1): box((0.09,0.016,2.8),(X+q*0.24,Y+0.12,1.35),mm.steel,bevel=0.002); box((0.016,0.062,2.8),(X+q*0.24,Y+0.085,1.35),mm.steel,bevel=0.002)
    cyl(0.03,0.07,(X-0.105,Y,0.16),'X',mm.steel,bevel=0.003,n=6); hm=mat('hose','#16181c',0,0.45,bump=0.25,bscale=500)
    tube([(p[0],p[1],p[2]),(p[0]+0.13,p[1],p[2]-0.02),(p[0]+0.25,p[1]-0.02,p[2]-0.35),(p[0]+0.34,p[1]+0.04,p[2]-0.62),(X-0.14,Y,0.16)],0.021,hm,smooth=True); cyl(0.026,0.05,(p[0]+0.02,p[1],p[2]),'X',mm.steel,bevel=0.003,n=6)
    quiet(area((-2.0,-2.4,2.7),(0.0,0,0.6),1.6,120,'#fff2e2'),True); quiet(area((2.6,-1.6,2.3),(0.2,0,0.7),1.2,70,'#d9e6ff'),True); quiet(area((-1.4,2.2,2.2),(0.0,0,0.8),1.0,40,'#e6f0ff'))
    camera((-0.25,-2.45,1.12),(0.05,0.10,0.72),lens=33,fstop=4,focus=(-0.1,-0.2,0.7)); done(dict(tank=(-0.42,-0.24,0.35),motor=(-0.56,-0.05,0.90),valve=(-0.175,-0.09,0.83),gauge=(-0.175,-0.11,0.795),hose=(0.17,-0.02,0.42),cylinder=(X,Y-0.08,0.75),piston=(X,Y-0.058,1.72),rail=(X+0.24,Y+0.06,1.3)))

if __name__=='__main__': globals()[scenes.name]()
