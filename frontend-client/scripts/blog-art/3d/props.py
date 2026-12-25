import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from paths import *
from lobby import *; from control import *
from kit import _obj
TX=lambda n:HERE+'/tex_%s.png'%n

class G:
    """collects the objects made inside `with G() as g:` so they can be moved/rotated together"""
    def __enter__(s): s.b=set(bpy.data.objects); return s
    def __exit__(s,*a): s.o=[o for o in bpy.data.objects if o not in s.b]
    def place(s,loc=(0,0,0),rot=(0,0,0),scale=1.0):
        T=Matrix.Translation(loc)@(Matrix.Rotation(rot[2],4,'Z')@Matrix.Rotation(rot[1],4,'Y')@Matrix.Rotation(rot[0],4,'X'))@Matrix.Scale(scale,4)
        for o in s.o: o.matrix_world=T@o.matrix_basis; 
        return s

def plate(pts,t,m,bevel=0.0012,z=0.0,name='plate'):
    """flat part from an outline in XY, extruded t upwards"""
    bm=bmesh.new(); v=[bm.verts.new((x,y,z)) for x,y in pts]; f=bm.faces.new(v); r=bmesh.ops.extrude_face_region(bm,geom=[f]); bmesh.ops.translate(bm,vec=(0,0,t),verts=[q for q in r['geom'] if isinstance(q,bmesh.types.BMVert)]); bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    return _obj(name,bm,m,bevel=bevel)
def arc(cx,cy,r,a0,a1,n=24): return [(cx+r*math.cos(R(a0+(a1-a0)*i/n)),cy+r*math.sin(R(a0+(a1-a0)*i/n))) for i in range(n+1)]

def spanner(mm,L=0.24,m=None):
    m=m or mat('chrome','#d9dde2',1.0,0.14,var=0.04)
    # open end on the right, ring on the left
    o=arc(L,0,0.024,150,48,14)+[(L+0.010,0.0095),(L-0.004,0.0088),(L-0.004,-0.0088),(L+0.010,-0.0095)]+arc(L,0,0.024,-48,-150,14)
    p=[(0.02,-0.0075)]+[(L-0.024,-0.0068)]; plate([(0.018,0.0075),(L-0.022,0.0075),(L-0.022,-0.0075),(0.018,-0.0075)],0.0052,m,z=0.0012); plate(o,0.0072,m); lathe([(0.0098,0),(0.0185,0),(0.0185,0.0085),(0.0098,0.0085)],(0,0,0),'Z',m,n=48,bevel=0.0008)
def screwdriver(mm,c='#c22a22',L=0.15):
    lathe([(0,0),(0.013,0.001),(0.0155,0.012),(0.0135,0.045),(0.0150,0.085),(0.0085,0.103),(0,0.103)],(0,0,0),'X',mat('drv'+c,c,0,0.28,coat=0.6),n=8); cyl(0.0032,L,(0.103+L/2,0,0),'X',mat('chrome','#d9dde2',1.0,0.14,var=0.04),bevel=0.0004,n=24); box((0.012,0.0072,0.0012),(0.103+L,0,0),mm.dsteel,bevel=0.0003)
def multimeter(mm):
    y=mat('mmY','#e8b51c',0,0.42,coat=0.25,bump=0.05); box((0.092,0.185,0.040),(0,0,0.020),y,bevel=0.010,seg=4); box((0.078,0.168,0.006),(0,0,0.041),mm.dark,bevel=0.004); box((0.064,0.042,0.003),(0,0.052,0.0445),mat('lcdF','#9fb39c',0,0.15,coat=0.8),bevel=0.0012)
    t=digits_tex('mm220','223.6',(420,250),fg=(18,28,20),bg=(168,186,160),fs=130); decal(t,(0.060,0.036),(0,0.052,0.0463),'Z+',rough=0.2,name='mmD'); cyl(0.024,0.007,(0,-0.012,0.0465),'Z',mm.rubber,bevel=0.0015); box((0.006,0.044,0.004),(0,-0.012,0.0515),y,bevel=0.0012,rot=(0,0,R(-28)))
    for x,c in ((-0.022,'#1c1e22'),(0,'#1c1e22'),(0.022,'#c22a22')): lathe([(0.0035,0),(0.0066,0),(0.0066,0.003),(0.0035,0.003)],(x,-0.064,0.044),'Z',mat('jk'+c,c,0,0.4),n=24)
    for x,c,e in ((0,'#1c1e22',-1),(0.022,'#c22a22',1)):
        m=mat('ld'+c,c,0,0.42,coat=0.2); cyl(0.006,0.03,(x,-0.064,0.062),'Z',m,bevel=0.001,n=20); tube([(x,-0.064,0.078),(x+e*0.02,-0.10,0.055),(x+e*0.10,-0.13,0.004),(x+e*0.17,-0.05,0.004),(x+e*0.15,0.05,0.005)],0.0022,m,smooth=True,res=5); cyl(0.0048,0.11,(x+e*0.147,0.107,0.0055),'Y',m,bevel=0.001,n=20); cyl(0.0012,0.022,(x+e*0.147,0.172,0.0055),'Y',mm.steel,bevel=0,n=12)
def hardhat(mm,c='#f4f4f1'):
    m=mat('hat'+c,c,0,0.26,coat=0.7); pr=[(0,0.150)]+[(0.112*math.sin(R(a)),0.150*math.cos(R(a))) for a in range(8,91,6)]+[(0.112,-0.010),(0.108,-0.010)]+[(0.108*math.sin(R(a)),0.146*math.cos(R(a))) for a in range(90,7,-6)]+[(0,0.146)]
    o=lathe(pr,(0,0,0.012),'Z',m,n=96); o.scale=(1.24,1,1)
    b=lathe([(0.108,0),(0.128,-0.006),(0.129,-0.003),(0.110,0.004)],(0,0,0.010),'Z',m,n=96); b.scale=(1.22,1.02,1)
    pk=[(x,y) for x,y in arc(0.080,0,0.100,-72,72,30)]; p=plate(pk+[(0.112,0.068),(0.120,0.03),(0.122,0),(0.120,-0.03),(0.112,-0.068)],0.0035,m,z=0.004); p.rotation_euler=(0,R(9),0); p.location=(0.0,0,0.016)
    for dy,h in ((0,0.0055),(-0.036,0.0035),(0.036,0.0035)):
        pts=[(1.24*0.112*math.cos(R(a))*(1 if abs(dy)<0.01 else 0.95),dy*(0.75+0.25*math.sin(R(a))),0.012+0.150*math.sin(R(a))*(1 if abs(dy)<0.01 else 0.955)) for a in range(18,163,6)]; tube(pts,0.0085 if dy==0 else 0.0058,m,res=6)
def clipboard(mm,tex='check',m=None):
    b=m or mat('hb','#7a4d2b',0,0.55,bump=0.12,bscale=180,var=0.08); box((0.235,0.330,0.004),(0,0,0.002),b,bevel=0.0016); box((0.212,0.292,0.0014),(0,-0.012,0.0048),mm.white,bevel=0); decal(TX(tex),(0.212,0.2925),(0,-0.012,0.0056),'Z+',rough=0.75,name='pp'+tex)
    s=mat('chrome','#d9dde2',1.0,0.14,var=0.04); box((0.120,0.026,0.006),(0,0.139,0.0095),s,bevel=0.002); cyl(0.0075,0.105,(0,0.150,0.0125),'X',s,bevel=0.001,n=28); box((0.062,0.012,0.018),(0,0.156,0.016),s,bevel=0.003)
def pen(mm,c='#0a3f8f'):
    m=mat('pen'+c,c,0,0.25,coat=0.7); cyl(0.0045,0.108,(0,0,0.0046),'X',m,bevel=0.0006,n=24); lathe([(0,0),(0.0045,0),(0.0011,0.017),(0,0.017)],(0.054,0,0.0046),'X',mm.steel,n=24); cyl(0.0047,0.006,(-0.030,0,0.0046),'X',mm.steel,bevel=0,n=24); box((0.036,0.002,0.0022),(-0.032,0,0.0104),mm.steel,bevel=0.0005)
def tape(mm):
    y=mat('tpY','#e8b51c',0,0.4,coat=0.3); box((0.070,0.036,0.066),(0,0,0.033),y,bevel=0.012,seg=5); cyl(0.024,0.0375,(0,0,0.034),'Y',mm.dark,bevel=0.002); box((0.105,0.019,0.0007),(0.085,0,0.006),mat('blade','#ecd34a',0,0.35),bevel=0); box((0.003,0.021,0.012),(0.138,0,0.004),mm.steel,bevel=0.0005)
def frame(mm,tex,w,h,loc,f=None):
    x,y,z=loc; m=f or mat('frW','#4a2f1a',0,0.35,coat=0.4,var=0.08); t=0.028
    for s in (-1,1): box((w+2*t,0.022,t),(x,y-0.011,z+s*(h/2+t/2)),m,bevel=0.003); box((t,0.022,h),(x+s*(w/2+t/2),y-0.011,z),m,bevel=0.003)
    decal(TX(tex),(w,h),(x,y-0.008,z),'Y-',rough=0.65,name='fr'+tex)
def reader(mm,x,y,z,on='#2f9bff'):
    k=mat('rdr','#14171b',0,0.18,coat=0.8); box((0.082,0.020,0.122),(x,y-0.010,z),k,bevel=0.008,seg=4); lathe([(0.0225,-0.001),(0.0262,-0.001),(0.0262,0.001),(0.0225,0.001)],(x,y-0.0208,z+0.012),'Y',mat('rled'+on,on,emit=10),n=64)
    for k_,r in enumerate((0.007,0.012,0.017)):
        pts=[(x-0.008+r*math.cos(R(a)),y-0.0212,z+0.012+r*math.sin(R(a))) for a in range(-45,46,9)]; tube(pts,0.0009,mat('rw','#dfe9f5',emit=1.2),res=3)
    box((0.020,0.002,0.003),(x,y-0.0206,z-0.044),mat('rledg','#38d06f',emit=8),bevel=0)
def card(mm,tex='card'):
    c=mat('cardE','#dfe6f0',0,0.35); o=[]; w,h,r=0.0856,0.0540,0.0035
    for cx,cy,a in ((w/2-r,h/2-r,0),(-w/2+r,h/2-r,90),(-w/2+r,-h/2+r,180),(w/2-r,-h/2+r,270)): o+=arc(cx,cy,r,a,a+90,6)
    plate(o,0.0009,c,bevel=0); decal(TX(tex),(w-0.0016,h-0.0016),(0,0,0.00098),'Z+',rough=0.22,name='cd'+tex)
def fob(mm,c='#0a7be8'):
    m=mat('fob'+c,c,0,0.3,coat=0.6); o=arc(0,0,0.0155,-150,150,40)+[(-0.026,0.0052),(-0.029,0),(-0.026,-0.0052)]; plate(o,0.0050,m,bevel=0.0014); cyl(0.0105,0.0008,(0,0,0.0052),'Z',mm.dark,bevel=0,n=48); tube([(-0.036+0.0135*math.cos(2*math.pi*i/28),0.0135*math.sin(2*math.pi*i/28),0.003) for i in range(28)],0.0009,mm.steel,cyclic=True)
def remote(mm):
    m=mat('rem','#1a1e24',0,0.3,coat=0.5); box((0.034,0.062,0.012),(0,0,0.006),m,bevel=0.0052,seg=4)
    for k,c in enumerate(('#2fbf6b','#d6322a')): cyl(0.0068,0.004,(0,0.010-k*0.020,0.0122),'Z',mat('rb'+c,c,0,0.35),bevel=0.0009,n=32)
    cyl(0.0014,0.0016,(0,0.024,0.0122),'Z',mat('rl2','#38d06f',emit=6),bevel=0,n=16); tube([(0.012*math.cos(2*math.pi*i/28),0.042+0.012*math.sin(2*math.pi*i/28),0.005) for i in range(28)],0.0009,mm.steel,cyclic=True)
def wheelchair(mm):
    k=mat('wcF','#20252c',0,0.35,coat=0.4); s=mat('chrome','#d9dde2',1.0,0.14,var=0.04); f=mat('wcC','#1b3e78',0,0.85,bump=0.3,bscale=400)
    for q in (-1,1):
        x=q*0.29; tube([(x,0.0+0.285*math.cos(2*math.pi*i/64),0.300+0.285*math.sin(2*math.pi*i/64)) for i in range(64)],0.0145,mm.rubber,cyclic=True); tube([(x,0.262*math.cos(2*math.pi*i/64),0.300+0.262*math.sin(2*math.pi*i/64)) for i in range(64)],0.0085,s,cyclic=True); tube([(x+q*0.030,0.250*math.cos(2*math.pi*i/64),0.300+0.250*math.sin(2*math.pi*i/64)) for i in range(64)],0.0075,s,cyclic=True); cyl(0.028,0.06,(x,0,0.300),'X',s,bevel=0.003)
        for i in range(20): a=2*math.pi*i/20; tube([(x+q*0.012,0.02*math.cos(a+0.5),0.300+0.02*math.sin(a+0.5)),(x,0.262*math.cos(a),0.300+0.262*math.sin(a))],0.0012,s,res=2)
        xi=q*0.215; tube([(xi,0.215,0.93),(xi,0.205,0.88),(xi,0.180,0.50),(xi,0.175,0.20)],0.0115,k); tube([(xi,0.215,0.925),(xi,0.300,0.915)],0.0135,mm.rubber); tube([(xi,0.180,0.50),(xi,-0.24,0.50)],0.0115,k); tube([(xi,-0.24,0.50),(xi,-0.30,0.44),(xi,-0.385,0.13)],0.0115,k,smooth=False); tube([(xi,0.175,0.21),(xi,-0.28,0.21),(xi,-0.30,0.44)],0.0115,k); tube([(xi,0.19,0.70),(xi,-0.16,0.70),(xi,-0.19,0.67),(xi,-0.19,0.50)],0.0100,k); box((0.045,0.27,0.026),(xi,-0.02,0.715),mm.rubber,bevel=0.009,seg=4)
        cyl(0.062,0.026,(xi+q*0.02,-0.27,0.064),'X',mm.rubber,bevel=0.005); cyl(0.030,0.028,(xi+q*0.02,-0.27,0.064),'X',s,bevel=0.002); tube([(xi+q*0.02,-0.27,0.064),(xi+q*0.012,-0.265,0.135),(xi,-0.265,0.21)],0.009,k); box((0.14,0.13,0.010),(q*0.105,-0.425,0.115),k,bevel=0.004,rot=(R(-12),0,0))
    b=box((0.42,0.42,0.045),(0,-0.03,0.520),f,bevel=0.014,seg=4); box((0.42,0.035,0.42),(0,0.185,0.700),f,bevel=0.012,seg=4,rot=(R(-5),0,0)); 
    tube([(-0.21,-0.03,0.23),(0.21,-0.03,0.49)],0.009,k); tube([(0.21,-0.03,0.23),(-0.21,-0.03,0.49)],0.009,k)
def swing_door(mm,x,yf,W=0.80,H=2.05,ang=24,hinge=-1,color=None):
    """semi automatic landing door: hinged leaf with a narrow glass, handle and closer"""
    m=color or mat('doorP','#8d99a6',0,0.38,coat=0.4,bump=0.08,bscale=420)
    with G() as g:
        w=0.13; hx=W/2-0.02
        for a,b in ((-hx+0.0,-w/2),(w/2,hx)): box((b-a,0.045,H-0.02),((a+b)/2,0,H/2),m,bevel=0.004)
        box((w+0.002,0.045,0.62),(0,0,0.31+0.01),m,bevel=0.003); box((w+0.002,0.045,H-1.72),(0,0,(H+1.70)/2),m,bevel=0.003); box((w-0.004,0.010,1.10),(0,0,1.17),mat('dglass','#dcecf2',0,0.04,trans=0.9,ior=1.3),bevel=0.001)
        for s in (-1,1): box((0.012,0.052,1.12),(s*(w/2-0.004),0,1.17),mm.alu,bevel=0.001); box((w,0.052,0.012),(0,0,1.17+s*0.55),mm.alu,bevel=0.001)
        q=-hinge*(hx-0.075); tube([(q,-0.030,0.92),(q,-0.075,0.92),(q,-0.075,1.24),(q,-0.030,1.24)],0.0115,mat('chrome','#d9dde2',1.0,0.14,var=0.04)); box((0.24,0.045,0.055),(hinge*(hx-0.20),-0.045,H-0.10),mm.alu,bevel=0.006)
    a=R(ang)*(1 if hinge<0 else -1); hxw=x+hinge*hx; c,s=math.cos(-a),math.sin(-a)
    g.place((hxw-hinge*hx*c,yf-hinge*hx*s,0),(0,0,-a)); return g

def oakmat(name='oak',f='oak',scale=0.8,rough=0.36,coat=0.3): return imgmat(name,TX(f),scale,0.0,rough,coat=coat,rot=R(90))
def boards(x0,x1,y0,y1,z=0.0,w=0.16,L=1.7,m=None,t=0.02):
    """staggered floorboards along Y, each with its own piece of the grain"""
    m=m or oakmat(); random.seed(11); n=int((x1-x0)/w)
    for i in range(n+1):
        y=y0-random.random()*L
        while y<y1:
            a,b=max(y,y0),min(y+L,y1); y+=L
            if b-a<0.05: continue
            o=box((w-0.0022,b-a-0.0022,t),(0,0,0),m,bevel=0.0012,seg=1); dx,dy=random.uniform(-3,3),random.uniform(-3,3)
            for v in o.data.vertices: v.co.x+=dx; v.co.y+=dy
            o.location=(x0+(i+0.5)*w-dx,(a+b)/2-dy,z-t/2)
