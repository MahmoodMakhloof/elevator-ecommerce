import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from paths import *
from scenes import *; import scenes; from props import *
scenes.name,scenes.q=(sys.argv+["",""])[-2:] if len(sys.argv)<3 else sys.argv[-2:]

def lobby_set(openf=0.86,disp='1',back='walnut',floor='granite',x0=-2.6,x1=2.6,plantat=None,ck={},wallc=None,**k):
    s,mm=start(hi=k.pop('hi',56)); world('#f4f1ec','#d8cfc2',0.30); interior(mm,back=back,floor=floor,lit=disp,copkw=dict(display=disp)|ck)
    if wallc: k['wall']=mat('pl'+wallc,wallc,0,0.82,bump=0.25,bscale=38,var=0.05,vscale=2)
    landing(mm,openf=openf,disp=disp,x0=x0,x1=x1,**k); cabin_front(mm,openf=max(0.0,openf+0.04) if openf>0.02 else 0.0); hall(mm,x0=x0,x1=x1)
    if plantat: plant(plantat,1.05)
    area((0.0,-2.2,2.70),(0,-1.2,0),2.2,95,'#fff0dc'); quiet(area((-1.7,-3.2,2.2),(0.2,0,1.2),1.2,40,'#e9f1ff')); s.view_settings.exposure=0.38
    return s,mm

def doors():
    s,mm=start(hi=56); world('#f4f1ec','#d8cfc2',0.30); interior(mm,back='walnut',floor='granite',lit='2',copkw=dict(display='2'))
    X=1.62; w=imgmat('wallMarble',TEX+'marble.webp',0.42,0.0,0.22,coat=0.4)
    f=landing(mm,openf=0.42,disp='2',x0=-2.3,x1=X/2,lopside=-1); cabin_front(mm,openf=0.46)
    landing(mm,x=X,disp='2',x0=X/2,x1=3.6,kind='none',W=0.86); swing_door(mm,X,f+0.03,ang=30,W=0.86,H=2.10,hinge=1)
    mat('dk','#14161a',0,0.9); box((1.3,0.04,2.4),(X,0.62,1.2),mm.wall,bevel=0); box((0.03,0.8,2.4),(X-0.62,0.25,1.2),mm.wall,bevel=0); box((0.03,0.8,2.4),(X+0.62,0.25,1.2),mm.wall,bevel=0); box((1.3,0.8,0.04),(X,0.25,-0.02),mm.dark,bevel=0); quiet(area((X,0.25,2.2),(X,0.2,0),0.5,9,'#fff1de'))
    hall(mm,x0=-2.3,x1=3.6); area((0.6,-2.4,2.70),(0.7,-1.2,0),2.2,105,'#fff0dc'); quiet(area((-1.2,-3.2,2.2),(0.8,0,1.2),1.2,40,'#e9f1ff')); s.view_settings.exposure=0.34
    camera((0.35,-3.75,1.42),(0.80,0,1.05),lens=26,fstop=6,focus=(0.8,-0.2,1.1)); done()

def counter(mm,z=0.92,y=-2.05,w=2.4,d=0.62,tex='walnut'):
    box((w,d,0.045),(0,y,z-0.0225),imgmat('ctr',TEX+tex+'.webp',1.1,0.0,0.30,coat=0.5,rot=R(90)),bevel=0.004)
def choose_company():
    s,mm=lobby_set(openf=0.86,plantat=(1.25,-0.62,0),hi=60); Z=0.92; counter(mm,Z)
    with G() as a: clipboard(mm,'check')
    a.place((0.02,-2.14,Z),(0,0,R(14)))
    with G() as b: hardhat(mm)
    b.place((-0.27,-1.95,Z),(0,0,R(-128)))
    with G() as c: pen(mm)
    c.place((0.175,-2.16,Z),(0,0,R(66)))
    with G() as d: tape(mm)
    d.place((0.275,-2.02,Z),(0,0,R(205)))
    quiet(area((-0.6,-2.6,1.75),(0,-2.05,Z),0.5,7,'#fff4e6'),True)
    camera((0.10,-2.84,1.50),(0.0,-1.98,0.985),lens=32,fstop=2.6,focus=(0.0,-2.12,Z)); done()

def license_():
    s,mm=lobby_set(openf=0.0,disp='1',plantat=None,x1=3.0,wallc='#d3bf9c'); f=-0.26
    frame(mm,'permit',0.70,0.504,(1.44,f,1.50)); plant((2.10,-0.55,0),1.0)
    quiet(area((1.2,-1.5,2.4),(1.4,-0.2,1.5),0.6,14,'#fff4e6'))
    camera((1.42,-2.10,1.46),(1.06,0,1.37),lens=31,fstop=5,focus=(1.4,-0.26,1.5)); done()

def elderly_lift():
    s,mm=start(hi=56); world('#f4f1ec','#d8cfc2',0.30); interior(mm,back='steel',wall='walnut',floor='marble',lit='1',copkw=dict(display='1'),mirror=True)
    landing(mm,openf=0.98,disp='1',W=1.0,x0=-2.8,x1=2.6,wall=mat('plC','#e4dccf',0,0.82,bump=0.22,bscale=38,var=0.05,vscale=2)); cabin_front(mm,openf=1.0,dw=1.0); hall(mm,x0=-2.8,x1=2.6)
    with G() as w: wheelchair(mm)
    w.place((-0.62,-1.30,0),(0,0,R(150)))
    area((0.0,-2.2,2.70),(0,-1.2,0),2.2,95,'#fff0dc'); quiet(area((-1.7,-3.2,2.2),(-0.2,0,1.0),1.2,45,'#e9f1ff')); s.view_settings.exposure=0.36
    camera((-1.50,-3.95,1.42),(-0.16,0,0.84),lens=29,fstop=5.6,focus=(-0.6,-1.2,0.7)); done()

def emergency():
    s,mm=start(hi=64); world('#38414d','#1d232b',0.10); interior(mm,back='steel',floor='granite',lit=None,ceil='none',copkw=dict(display='--',floors=('4','3','2','1','G')),mirror=False)
    for o in list(bpy.data.objects):
        if o.type=='LIGHT': bpy.data.objects.remove(o)
    X=-0.70; # emergency light strip and glowing alarm button
    cyl(0.046,0.004,(X+0.0145,0.36,1.18+1.25*0.17-5*0.083-0.035-0.115),'X',mm.steelb,bevel=0.001,n=48)
    for i in range(5):
        for j in range(5):
            if (i-2)**2+(j-2)**2<6: cyl(0.0028,0.003,(X+0.0175,0.36+(i-2)*0.0135,1.18+1.25*0.17-5*0.083-0.150+(j-2)*0.0135),'X',mm.rubber,bevel=0,n=12)
    v=1.18+1.25*0.17-5*0.083-0.035; lathe([(0.0215,-0.004),(0.0262,-0.004),(0.0262,0.004),(0.0215,0.004)],(X+0.018,0.324,v),'X',mat('ringA','#ff9d1c',emit=16),n=64)
    area((0.10,0.9,2.25),(-0.5,0.4,1.0),0.45,17,'#dbe8ff'); area((-0.35,0.12,1.5),(-0.70,0.36,1.05),0.25,1.1,'#ffb45a'); box((0.45,0.10,0.02),(0.0,1.1,2.24),mat('emL','#e3edff',emit=9),bevel=0)
    s.view_settings.exposure=0.75
    camera((-0.22,-0.04,1.17),(-0.70,0.43,1.000),lens=26,fstop=2.8,focus=(-0.69,0.33,1.0)); done()

def access_control():
    s,mm=lobby_set(openf=0.55,plantat=None,hi=60,lopside=-1); f=-0.26; reader(mm,0.80,f,1.09); Z=0.92; counter(mm,Z,y=-1.35,w=2.6,d=0.5)
    for i,(t,x,y,a) in enumerate((('card',0.71,-1.33,18),('card2',0.635,-1.27,-24))):
        with G() as c: card(mm,t)
        c.place((x,y,Z+0.0004+(1-i)*0.0012),(0,0,R(a)))
    with G() as r: remote(mm)
    r.place((0.86,-1.31,Z),(0,0,R(-32)))
    with G() as r: fob(mm)
    r.place((0.565,-1.37,Z),(0,0,R(200)))
    with G() as r: fob(mm,'#e0a313')
    r.place((0.805,-1.415,Z),(0,0,R(60)))
    quiet(area((0.2,-1.9,1.7),(0.7,-1.35,Z),0.4,5,'#fff4e6'),True)
    camera((0.66,-1.98,1.27),(0.735,-1.20,1.010),lens=35,fstop=3.6,focus=(0.72,-1.33,Z)); done()

if __name__=='__main__': globals()[scenes.name]()
