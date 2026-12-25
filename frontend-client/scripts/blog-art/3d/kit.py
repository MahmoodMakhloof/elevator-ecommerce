"""Small modelling kit for Montra's technical pictures (Blender/Cycles, CPU)."""
import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from paths import *
import bpy, bmesh, math, random, os
from mathutils import Vector, Matrix
R=math.radians
TEX=SITE+'/public/materials/cabin/'

def reset(w=1600,h=900,samples=96):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene; s.render.engine='CYCLES'; c=s.cycles
    c.device='CPU'; c.samples=samples; c.use_adaptive_sampling=True; c.adaptive_threshold=0.06; c.adaptive_min_samples=12
    c.use_denoising=True; c.max_bounces=6; c.diffuse_bounces=2; c.glossy_bounces=4; c.transmission_bounces=6
    c.caustics_reflective=False; c.caustics_refractive=False; c.sample_clamp_indirect=6
    s.render.resolution_x=w; s.render.resolution_y=h; s.render.resolution_percentage=100
    s.render.image_settings.file_format='PNG'; s.render.threads_mode='AUTO'
    s.view_settings.view_transform='AgX'; s.view_settings.look='AgX - Medium High Contrast'
    s.render.use_persistent_data=True; s.view_settings.exposure=0.55
    return s

def col(h):
    h=h.lstrip('#'); v=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    return tuple([(x/12.92 if x<=0.04045 else ((x+0.055)/1.055)**2.4) for x in v]+[1])

def world(top='#dfe8f3',bottom='#8fa1b8',strength=0.7):
    w=bpy.data.worlds.new('w'); bpy.context.scene.world=w; w.use_nodes=True; n=w.node_tree.nodes; l=w.node_tree.links; n.clear()
    out=n.new('ShaderNodeOutputWorld'); bg=n.new('ShaderNodeBackground'); bg.inputs['Strength'].default_value=strength
    ramp=n.new('ShaderNodeValToRGB'); ramp.color_ramp.elements[0].color=col(bottom); ramp.color_ramp.elements[1].color=col(top)
    tc=n.new('ShaderNodeTexCoord'); sp=n.new('ShaderNodeSeparateXYZ'); mp=n.new('ShaderNodeMapRange'); mp.inputs['From Min'].default_value=-1
    l.new(tc.outputs['Generated'],sp.inputs[0]); l.new(sp.outputs['Z'],mp.inputs['Value']); l.new(mp.outputs[0],ramp.inputs[0]); l.new(ramp.outputs[0],bg.inputs[0]); l.new(bg.outputs[0],out.inputs[0])

_m={}
def mat(name,color='#888888',metal=0.0,rough=0.5,coat=0.0,bump=0.0,bscale=200,trans=0.0,emit=0,aniso=0.0,var=0.0,vscale=8,ior=1.45,alpha=1):
    key=name
    if key in bpy.data.materials: return bpy.data.materials[key]
    m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links
    p=next(x for x in n if x.type=='BSDF_PRINCIPLED')
    p.inputs['Base Color'].default_value=col(color); p.inputs['Metallic'].default_value=metal; p.inputs['Roughness'].default_value=rough
    p.inputs['IOR'].default_value=ior
    if 'Coat Weight' in p.inputs: p.inputs['Coat Weight'].default_value=coat; p.inputs['Coat Roughness'].default_value=0.12
    if trans: p.inputs['Transmission Weight'].default_value=trans
    if aniso: p.inputs['Anisotropic'].default_value=aniso
    if emit: p.inputs['Emission Color'].default_value=col(color); p.inputs['Emission Strength'].default_value=emit
    tc=n.new('ShaderNodeTexCoord')
    if var:
        t=n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value=vscale; t.inputs['Detail'].default_value=6
        l.new(tc.outputs['Object'],t.inputs['Vector'])
        mr=n.new('ShaderNodeMapRange'); mr.inputs['To Min'].default_value=max(0.02,rough-var); mr.inputs['To Max'].default_value=min(1,rough+var)
        l.new(t.outputs[0],mr.inputs['Value']); l.new(mr.outputs[0],p.inputs['Roughness'])
        mx=n.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=min(1,var*2.2)
        mx.inputs[6].default_value=col(color); l.new(t.outputs[0],mx.inputs[7]); l.new(mx.outputs[2],p.inputs['Base Color'])
    if bump:
        t=n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value=bscale; t.inputs['Detail'].default_value=8
        l.new(tc.outputs['Object'],t.inputs['Vector']); b=n.new('ShaderNodeBump'); b.inputs['Strength'].default_value=bump; b.inputs['Distance'].default_value=0.004
        l.new(t.outputs[0],b.inputs['Height']); l.new(b.outputs[0],p.inputs['Normal'])
    return m

def imgmat(name,file,scale=1.0,metal=0.0,rough=0.3,coat=0.0,rot=0.0,tint=None):
    if name in bpy.data.materials: return bpy.data.materials[name]
    m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links
    p=next(x for x in n if x.type=='BSDF_PRINCIPLED'); p.inputs['Metallic'].default_value=metal; p.inputs['Roughness'].default_value=rough
    p.inputs['Coat Weight'].default_value=coat; p.inputs['Coat Roughness'].default_value=0.05
    im=n.new('ShaderNodeTexImage'); im.image=bpy.data.images.load(file); im.projection='BOX'; im.projection_blend=0.05; im.extension='MIRROR'
    tc=n.new('ShaderNodeTexCoord'); mp=n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(scale,)*3; mp.inputs['Rotation'].default_value=(0,0,rot)
    l.new(tc.outputs['Object'],mp.inputs[0]); l.new(mp.outputs[0],im.inputs[0])
    if tint:
        mx=n.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=1; mx.inputs[7].default_value=col(tint)
        l.new(im.outputs[0],mx.inputs[6]); l.new(mx.outputs[2],p.inputs['Base Color'])
    else: l.new(im.outputs[0],p.inputs['Base Color'])
    return m

def _obj(name,bm,m=None,smooth=True,bevel=0,seg=2,parent=None):
    me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(o)
    if m: me.materials.append(m)
    if bevel:
        b=o.modifiers.new('b','BEVEL'); b.width=bevel; b.segments=seg; b.limit_method='ANGLE'; b.angle_limit=R(35); b.harden_normals=False
    if smooth:
        for f in me.polygons: f.use_smooth=True
        e=o.modifiers.new('n','WEIGHTED_NORMAL'); e.keep_sharp=True
        try: me.set_sharp_from_angle(angle=R(35))
        except Exception: pass
    if parent: o.parent=parent
    return o

def box(size,loc=(0,0,0),m=None,bevel=0.004,rot=(0,0,0),name='box',seg=2):
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1); bmesh.ops.scale(bm,vec=size,verts=bm.verts)
    o=_obj(name,bm,m,bevel=bevel,seg=seg); o.location=loc; o.rotation_euler=rot; return o

def cyl(r,h,loc=(0,0,0),axis='Z',m=None,bevel=0.003,n=64,r2=None,name='cyl',rot=None):
    bm=bmesh.new(); bmesh.ops.create_cone(bm,cap_ends=True,segments=n,radius1=r,radius2=r if r2 is None else r2,depth=h)
    o=_obj(name,bm,m,bevel=bevel); o.location=loc
    o.rotation_euler=rot or {'Z':(0,0,0),'X':(0,R(90),0),'Y':(R(90),0,0)}[axis]; return o

def lathe(profile,loc=(0,0,0),axis='Z',m=None,n=96,name='lathe',bevel=0):
    """profile: list of (radius, height) around Z, closed automatically."""
    bm=bmesh.new(); rings=[]
    for k in range(n):
        a=2*math.pi*k/n; rings.append([bm.verts.new((r*math.cos(a),r*math.sin(a),z)) for r,z in profile])
    P=len(profile)
    for k in range(n):
        A=rings[k]; B=rings[(k+1)%n]
        for i in range(P):
            j=(i+1)%P
            try: bm.faces.new((A[i],B[i],B[j],A[j]))
            except ValueError: pass
    bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-6); bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    o=_obj(name,bm,m,bevel=bevel); o.location=loc; o.rotation_euler={'Z':(0,0,0),'X':(0,R(90),0),'Y':(R(90),0,0)}[axis]; return o

def tube(points,r,m=None,cyclic=False,name='tube',res=8,smooth=False):
    c=bpy.data.curves.new(name,'CURVE'); c.dimensions='3D'; c.bevel_depth=r; c.bevel_resolution=res; c.resolution_u=16
    s=c.splines.new('BEZIER' if smooth else 'POLY')
    if smooth:
        s.bezier_points.add(len(points)-1)
        for p,q in zip(s.bezier_points,points): p.co=q; p.handle_left_type=p.handle_right_type='AUTO'
    else:
        s.points.add(len(points)-1)
        for p,q in zip(s.points,points): p.co=(*q,1)
    s.use_cyclic_u=cyclic; o=bpy.data.objects.new(name,c); bpy.context.collection.objects.link(o)
    if m: c.materials.append(m)
    c.use_fill_caps=True; return o

def bolts(center,axis,radius,count,m,size=0.009,head=0.007,start=0):
    out=[]
    for k in range(count):
        a=start+2*math.pi*k/count; u,v=radius*math.cos(a),radius*math.sin(a)
        p={'X':(0,u,v),'Y':(u,0,v),'Z':(u,v,0)}[axis]
        out.append(cyl(size,head,(center[0]+p[0],center[1]+p[1],center[2]+p[2]),axis,m,bevel=0.0012,n=6,name='bolt'))
    return out

def area(loc,target,size,power,color='#ffffff',sy=None):
    d=bpy.data.lights.new('a','AREA'); d.energy=power; d.color=col(color)[:3]; d.size=size
    if sy: d.shape='RECTANGLE'; d.size_y=sy
    o=bpy.data.objects.new('a',d); bpy.context.collection.objects.link(o); o.location=loc
    o.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); return o

def camera(loc,target,lens=50,fstop=None,focus=None,shift=(0,0)):
    d=bpy.data.cameras.new('c'); d.lens=lens; o=bpy.data.objects.new('c',d); bpy.context.collection.objects.link(o); o.location=loc
    o.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); d.shift_x,d.shift_y=shift
    if fstop: d.dof.use_dof=True; d.dof.aperture_fstop=fstop; d.dof.focus_distance=(Vector(focus or target)-Vector(loc)).length
    bpy.context.scene.camera=o; return o

def render(path):
    bpy.context.scene.render.filepath=path; bpy.ops.render.render(write_still=True); print('saved',path)

def project(p):
    from bpy_extras.object_utils import world_to_camera_view
    s=bpy.context.scene; v=world_to_camera_view(s,s.camera,Vector(p)); return v.x*s.render.resolution_x,(1-v.y)*s.render.resolution_y

# ---- shared materials -------------------------------------------------------
def M():
    class X: pass
    x=X()
    x.blue=mat('paintBlue','#1c4f93',0.0,0.36,coat=0.5,bump=0.12,bscale=320,var=0.06)
    x.navy=mat('paintNavy','#16294a',0.0,0.38,coat=0.45,bump=0.12,bscale=320,var=0.05)
    x.grey=mat('paintGrey','#7d8893',0.0,0.42,coat=0.35,bump=0.15,bscale=300,var=0.08)
    x.light=mat('paintLight','#c9d0d8',0.0,0.40,coat=0.3,bump=0.1,bscale=300,var=0.05)
    x.dark=mat('paintDark','#23282f',0.0,0.45,coat=0.2,bump=0.12,bscale=300,var=0.06)
    x.yellow=mat('paintYellow','#e0a313',0.0,0.40,coat=0.35,bump=0.1,bscale=300,var=0.06)
    x.red=mat('paintRed','#b3261e',0.0,0.4,coat=0.3)
    x.steel=mat('steel','#b9bec4',1.0,0.28,var=0.10,vscale=14)
    x.dsteel=mat('darksteel','#5d646d',1.0,0.36,var=0.12,vscale=12)
    x.iron=mat('iron','#4b4f55',0.85,0.55,bump=0.35,bscale=180,var=0.12)
    x.rope=mat('rope','#8d9094',1.0,0.38,bump=0.8,bscale=900,var=0.15,vscale=60)
    x.rubber=mat('rubber','#15171a',0.0,0.7)
    x.copper=mat('copper','#b5672f',1.0,0.3)
    x.alu=mat('alu','#d6dade',1.0,0.33,var=0.06)
    x.concrete=mat('concrete','#a3a5a6',0.0,0.85,bump=0.5,bscale=60,var=0.12,vscale=5)
    x.wall=mat('wall','#c3c8ce',0.0,0.9,bump=0.25,bscale=80,var=0.05,vscale=2)
    x.plate=mat('plate','#e6e9ec',1.0,0.35)
    x.glass=mat('glass','#e9f4fb',0.0,0.02,trans=1.0,ior=1.45)
    x.white=mat('white','#f2f4f6',0,0.5)
    return x

def quiet(o,glossy=False,cam=False):
    o.visible_glossy=glossy; o.visible_camera=cam; return o

def machine_room(mm,holes=(),cab=True,window=True,yellow=True,cabs=(-2.35,-1.45),winx=1.75):
    """Realistic machine room around the origin; floor top at z=-0.05."""
    f=mat('epoxy','#6f7a80',0.0,0.34,coat=0.3,bump=0.22,bscale=30,var=0.13,vscale=2.2)
    w=mat('plaster','#c9c6be',0.0,0.92,bump=0.35,bscale=45,var=0.08,vscale=1.6); lw=mat('plasterLow','#7e8f9c',0.0,0.6,bump=0.25,bscale=45,var=0.08,vscale=1.6)
    box((10,8,0.2),(0,1.0,-0.15),f,bevel=0)
    box((10,0.2,2.6),(0,2.9,2.45),w,bevel=0); box((10,0.21,1.25),(0,2.9,0.575),lw,bevel=0)
    box((0.2,8,2.6),(-3.9,1.0,2.45),w,bevel=0); box((0.21,8,1.25),(-3.9,1.0,0.575),lw,bevel=0)
    box((10,8,0.2),(0,1.0,3.35),w,bevel=0)
    if yellow:
        y=mat('line','#d9a514',0,0.55,bump=0.2,bscale=60,var=0.1)
        box((3.4,0.07,0.003),(0.1,-0.95,-0.0485),y,bevel=0); box((0.07,2.2,0.003),(-1.6,0.15,-0.0485),y,bevel=0); box((0.07,2.2,0.003),(1.8,0.15,-0.0485),y,bevel=0)
    for h in holes: box((h[2],h[3],0.004),(h[0],h[1],-0.0482),mm.rubber,bevel=0); 
    for h in holes:
        for s in (-1,1): box((h[2]+0.03,0.012,0.03),(h[0],h[1]+s*(h[3]/2+0.006),-0.035),mm.dsteel,bevel=0.001); box((0.012,h[3]+0.03,0.03),(h[0]+s*(h[2]/2+0.006),h[1],-0.035),mm.dsteel,bevel=0.001)
    if cab:
        for i,x in enumerate(cabs):
            box((0.82,0.42,1.95),(x,2.55,0.93),mm.light,bevel=0.008); box((0.76,0.012,1.80),(x,2.335,0.95),mm.light,bevel=0.006); box((0.03,0.03,0.14),(x+0.30,2.32,1.0),mm.dark,bevel=0.004)
            for k,c in enumerate(('#2fbf6b','#f2b01e','#d6322a')): cyl(0.016,0.02,(x-0.16+k*0.09,2.325,1.62),'Y',mat('lamp%d'%k,c,0,0.3,emit=2.5 if k==0 else 0.25),bevel=0.002)
        box((3.4,0.16,0.05),(cabs[0]+1.45,2.70,2.55),mm.dsteel,bevel=0.002)
        for k in range(4): tube([(-3.8,2.66+k*0.03,2.60),(0.9,2.66+k*0.03,2.60),(2.6,2.66+k*0.03,2.60)],0.012,mm.rubber)
    if window:
        L=mat('sky','#e9f2ff',emit=5.0); box((1.3,0.02,0.9),(winx,2.79,1.95),L,bevel=0)
        for q in (-0.65,0,0.65): box((0.045,0.06,0.95),(winx+q,2.77,1.95),mm.dark,bevel=0.002)
        for q in (-0.45,0.45): box((1.36,0.06,0.045),(winx,2.77,1.95+q),mm.dark,bevel=0.002)
    for x in (-1.6,1.4):
        box((1.25,0.10,0.05),(x,0.9,3.20),mm.white,bevel=0.004); box((1.18,0.07,0.012),(x,0.9,3.17),mat('tubeL','#f6f9ff',emit=9),bevel=0)
