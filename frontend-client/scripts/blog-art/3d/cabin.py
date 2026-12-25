import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from paths import *
from kit import *
import numpy as np

def digits_tex(name,rows,size=(256,256),fg=(255,255,255),bg=(18,20,24),fs=150,font='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'):
    """small texture with text, for buttons and displays"""
    from PIL import Image,ImageDraw,ImageFont
    p=HERE+'/tex_%s.png'%name
    im=Image.new('RGB',size,bg); d=ImageDraw.Draw(im); f=ImageFont.truetype(font,fs)
    b=d.textbbox((0,0),rows,font=f); d.text(((size[0]-(b[2]-b[0]))/2-b[0],(size[1]-(b[3]-b[1]))/2-b[1]),rows,font=f,fill=fg); im.save(p); return p

def decal(path,size,loc,normal='Y-',emit=0.0,rough=0.4,name='decal',metal=0.0,alpha=False,roll=0.0):
    """textured plane; normal: which way it faces"""
    bm=bmesh.new(); w,h=size; v=[bm.verts.new(c) for c in ((-w/2,-h/2,0),(w/2,-h/2,0),(w/2,h/2,0),(-w/2,h/2,0))]; f=bm.faces.new(v)
    uv=bm.loops.layers.uv.new(); 
    for l,c in zip(f.loops,((0,0),(1,0),(1,1),(0,1))): l[uv].uv=c
    m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree.nodes; k=m.node_tree.links; p=next(x for x in n if x.type=='BSDF_PRINCIPLED')
    im=n.new('ShaderNodeTexImage'); im.image=bpy.data.images.load(path); k.new(im.outputs[0],p.inputs['Base Color']); p.inputs['Roughness'].default_value=rough; p.inputs['Metallic'].default_value=metal
    if emit: k.new(im.outputs[0],p.inputs['Emission Color']); p.inputs['Emission Strength'].default_value=emit
    if alpha: k.new(im.outputs['Alpha'],p.inputs['Alpha'])
    o=_o(name,bm,m); o.location=loc
    o.rotation_euler={'Y-':(R(90),0,0),'Y+':(R(90),0,R(180)),'X+':(R(90),0,R(90)),'X-':(R(90),0,R(-90)),'Z+':(0,0,roll),'Z-':(R(180),0,0)}[normal]; return o
def _o(name,bm,m):
    from kit import _obj; return _obj(name,bm,m,smooth=False)

def cop(x,y,z,facing,mm,h=1.25,w=0.24,floors=('5','4','3','2','1','G'),lit=None,alarm=True,display='3'):
    """car operating panel on a wall. facing X+ or X- or Y-"""
    ax={'X+':1,'X-':-1}.get(facing)
    def P(u,d,v): # u along the wall, d outwards, v up
        if facing=='Y-': return (x+u,y-d,z+v)
        if facing=='X+': return (x+d,y+u,z+v)
        return (x-d,y-u,z+v)
    def S(a,b,c): return (a,b,c) if facing=='Y-' else (b,a,c)
    axis='Y' if facing=='Y-' else 'X'
    box(S(w,0.012,h),P(0,0.006,0),mm.steelb,bevel=0.003,name='cop')
    box(S(w*0.72,0.004,0.15),P(0,0.013,h*0.36),mat('dispglass','#07090c',0,0.08,coat=1),bevel=0.002,name='disp')
    t=digits_tex('disp'+display.replace('▲','u'),display,(320,220),fg=(120,205,255),bg=(5,7,10),fs=150); decal(t,(w*0.55,0.105),P(0,0.0155,h*0.36),facing,emit=2.2,name='dd'+display)
    n=len(floors)
    for i,f in enumerate(floors):
        v=h*0.17-i*0.083; r=0.021
        on=(f==lit)
        cyl(r+0.004,0.006,P(0,0.015,v),axis,mm.steel,bevel=0.001,n=48); cyl(r,0.009,P(0,0.0165,v),axis,mat('btnface','#cfd4da',1.0,0.25),bevel=0.0015,n=48)
        if on:
            for rr in (r+0.0012,): lathe([(r+0.0003,-0.0055),(r+0.0036,-0.0055),(r+0.0036,0.0055),(r+0.0003,0.0055)],P(0,0.0165,v),axis,mat('ring','#2f9bff',emit=9),n=48)
        t=digits_tex('b'+f,f,(160,160),fg=(25,30,38),bg=(207,212,218),fs=100); decal(t,(r*1.25,r*1.25),P(0,0.0215,v),facing,rough=0.3,name='n'+f+str(i),metal=0.6)
    if alarm:
        v=h*0.17-n*0.083-0.035
        cyl(0.024,0.006,P(-0.036,0.015,v),axis,mm.steel,bevel=0.001,n=48); cyl(0.020,0.010,P(-0.036,0.0175,v),axis,mat('alarm','#f2b01e',0,0.35,emit=0.6),bevel=0.0015,n=48)
        cyl(0.024,0.006,P(0.036,0.015,v),axis,mm.steel,bevel=0.001,n=48); cyl(0.020,0.010,P(0.036,0.0175,v),axis,mm.steel,bevel=0.0015,n=48)
        bell(P(-0.036,0.0232,v),facing)
def bell(p,facing):
    from PIL import Image,ImageDraw
    q=HERE+'/tex_bell.png'; im=Image.new('RGB',(200,200),(242,176,30)); d=ImageDraw.Draw(im); k=(30,30,34)
    d.pieslice([55,35,145,125],180,360,fill=k); d.rectangle([55,80,145,130],fill=k); d.polygon([(55,125),(145,125),(162,148),(38,148)],fill=k); d.ellipse([86,146,114,170],fill=k); im.save(q)
    decal(q,(0.026,0.026),p,facing,rough=0.4,name='bell',emit=0.4)

def interior(mm,W=1.40,D=1.45,H=2.30,wall='steel',back='walnut',floor='marble',rail=True,mirror=True,lit='3',ceil='slots',copside='X+',door='open',copkw={}):
    """Cabin interior seen from the entrance. x: width, y: depth (0 = door, D = back)."""
    mats=dict(steel=imgmat('wSteel',TEX+'steel.webp',0.9,1.0,0.30),walnut=imgmat('wWalnut',TEX+'walnut.webp',0.75,0.0,0.32,coat=0.5),marble=imgmat('fMarble',TEX+'marble.webp',0.7,0.0,0.10,coat=0.6),granite=imgmat('fGranite',TEX+'granite.webp',1.1,0.0,0.14,coat=0.6))
    mm.steelb=mats['steel']; g=0.006
    box((W+0.1,D+0.1,0.04),(0,D/2,-0.02),mats[floor],bevel=0)
    # side walls: three panels each with shadow gaps
    for s in (-1,1):
        for k in range(3):
            d=D/3; box((0.03,d-g,H-0.16),(s*(W/2+0.015),d*(k+0.5),(H-0.16)/2+0.10),mats[wall],bevel=0.002)
        box((0.034,D,0.10),(s*(W/2+0.006),D/2,0.05),mm.dsteel,bevel=0.002,name='kick'); box((0.02,D+0.05,H),(s*(W/2+0.045),D/2,H/2),mm.rubber,bevel=0)
    for k in range(3):
        w=W/3; box((w-g,0.03,H-0.16),(-W/2+w*(k+0.5),D+0.015,(H-0.16)/2+0.10),mats[back],bevel=0.002)
    box((W,0.034,0.10),(0,D+0.006,0.05),mm.dsteel,bevel=0.002); box((W+0.1,0.02,H),(0,D+0.045,H/2),mm.rubber,bevel=0)
    if mirror: box((W*0.62,0.006,0.95),(0,D-0.004,1.52),mat('mirror','#f3f6f8',1.0,0.015),bevel=0.003)
    if rail:
        def hr(a,b,st):
            tube([a,b],0.019,mm.steel,name='rail')
            for q in st: tube([(a[0]+(b[0]-a[0])*q,a[1]+(b[1]-a[1])*q,a[2]),(a[0]+(b[0]-a[0])*q+st_off[0],a[1]+(b[1]-a[1])*q+st_off[1],a[2])],0.008,mm.steel)
        st_off=(0,0.06); hr((-W/2+0.10,D-0.06,0.92),(W/2-0.10,D-0.06,0.92),(0.1,0.5,0.9))
        o=-1 if copside=='X-' else 1; st_off=(o*0.06,0); hr((o*(W/2-0.06),0.22,0.92),(o*(W/2-0.06),D-0.16,0.92),(0.1,0.9))
    # ceiling
    c=mat('ceil','#eef1f4',0.0,0.35); box((W+0.1,D+0.1,0.03),(0,D/2,H+0.015),mm.dark,bevel=0)
    if ceil=='slots':
        box((W*0.80,D*0.78,0.05),(0,D/2,H-0.05),mats['steel'],bevel=0.004)
        L=mat('led','#fff3e0',emit=16)
        for a,b in (((W*0.80+0.02,0.018,0.012),(0,D/2-D*0.39-0.012,H-0.055)),((W*0.80+0.02,0.018,0.012),(0,D/2+D*0.39+0.012,H-0.055)),((0.018,D*0.78,0.012),(-W*0.40-0.012,D/2,H-0.055)),((0.018,D*0.78,0.012),(W*0.40+0.012,D/2,H-0.055))): box(a,b,L,bevel=0)
        S=mat('spot','#fff6e8',emit=30)
        for sx in (-1,1):
            for q in (0.28,0.72): cyl(0.034,0.004,(sx*W*0.21,D*q,H-0.077),'Z',S,bevel=0); lathe([(0.034,-0.006),(0.044,-0.006),(0.044,0.002),(0.034,0.002)],(sx*W*0.21,D*q,H-0.077),'Z',mm.steel,n=40)
    area((0,D/2,H-0.10),(0,D/2,0),W*0.7,26,'#fff1de')
    cop(-W/2 if copside=='X+' else W/2,0.36,1.18,copside,mm,lit=lit,**copkw)
    return mats
