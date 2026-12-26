"""Builds the guide's 3D parts:  python3 build.py [key …] [--draft] [--only=glb|poster|data]

For each model in parts/: the mesh for the website (.glb), its soft shading (-ao.webp), the pictures search
engines and the apps show (.webp), its parts, movement and camera (.json), and the numbers' spots (packages/guides/views.ts).
"""
import importlib, json, math, os, subprocess, sys, time
import bpy, bmesh
from math import cos, radians as rad, sin
from mathutils import Matrix, Quaternion, Vector as V
from bpy_extras.object_utils import world_to_camera_view

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', '..')
OUT_MODELS = os.path.join(ROOT, 'frontend-client/public/models/guides')
OUT_IMAGES = os.path.join(ROOT, 'frontend-client/public/images/guides/3d')
VIEWS = os.path.join(ROOT, 'packages/guides/views.ts')  # where each part's number sits on the pictures
GRAIN = 64  # viewer.ts: the grain's UVs travel squeezed into 0..1
TMP = os.environ.get('GUIDE_TMP', '/tmp/guide-models')
sys.path.insert(0, HERE)
yup = lambda v: [round(v[0], 4), round(v[2], 4), round(-v[1], 4)]


def read_views():
    if not os.path.exists(VIEWS): return {}
    return json.loads(open(VIEWS).read().split('GuideView> = ', 1)[1].rsplit(' as ', 1)[0])


def write_views(views):
    rows = ',\n'.join(f'  {json.dumps(k)}: {json.dumps(v, separators=(",", ":"))}' for k, v in sorted(views.items()))
    open(VIEWS, 'w').write('''// Written by tools/guide-models/build.py: for each 3D part, the version of its files and where every piece sits on its
// pictures (assembled, taken apart, and each close-up), as fractions of width and height.
export type GuideSpots = Record<string, [number, number]>
export type GuideView = { v: string; spots: GuideSpots; openSpots?: GuideSpots; viewSpots?: Record<string, GuideSpots> }
export const GUIDE_VIEWS: Record<string, GuideView> = {\n''' + rows + '\n} as Record<string, GuideView>\n')


def frame(f, k):
    out = {'t': f[0]}
    if V(f[1]).length: out['p'] = yup(V(f[1]) * k)
    if f[2]: out['a'], out['d'] = yup(f[2][0]), f[2][1]
    if len(f) > 3 and f[3]: out['s'] = [f[3][0], f[3][2], f[3][1]]
    if len(f) > 4: out['g'] = f[4]
    return out


def bounds(obs):
    lo, hi = V((1e9,) * 3), V((-1e9,) * 3)
    for ob in obs:
        for c in ob.data.vertices:
            w = ob.matrix_world @ c.co
            for i in range(3): lo[i] = min(lo[i], w[i]); hi[i] = max(hi[i], w[i])
    return lo, hi


def camera_for(model, obs, aspect, pad=1.07, look=None):
    """Looks from az/el and backs off until every vertex is inside the frame, centred."""
    c = {**model.cam, **(look or {})}; a, e = rad(c['az']), rad(c['el'])
    back = V((cos(a) * cos(e), sin(a) * cos(e), sin(e)))
    q = back.to_track_quat('Z', 'Y'); inv = q.inverted()
    pts = [inv @ (ob.matrix_world @ v.co) for ob in obs for v in ob.data.vertices]
    ty = math.tan(rad(c['fov']) / 2); tx = ty * aspect
    # Fit: x/tx + z ≤ d for every point, on both sides; then centre on the two limits.
    r = max(p.x / tx + p.z for p in pts); l = max(-p.x / tx + p.z for p in pts)
    t = max(p.y / ty + p.z for p in pts); b = max(-p.y / ty + p.z for p in pts)
    cx, cy = (r - l) / 2 * tx, (t - b) / 2 * ty
    d = max((r + l) / 2, (t + b) / 2) * pad * c['fit']
    lo, hi = bounds(obs); mid = (lo + hi) / 2; depth = (inv @ mid).z
    pos = q @ V((cx, cy, d)); target = q @ V((cx, cy, depth))
    return pos, target, q


def pose(model, explode=0.0, clip=None, t=0.0):
    from mathutils import Vector
    for key, p in model.parts.items():
        ob = model.objects[key]
        base = p.pivot * model.scale
        move = p.explode * explode * model.scale; turn = Quaternion(); size = V((1, 1, 1))
        if clip:
            tr = model.clips[clip][1].get(key)
            if tr:
                i = max(0, max((j for j, f in enumerate(tr) if f[0] <= t), default=0)); A = tr[i]; B = tr[min(i + 1, len(tr) - 1)]
                u = 0 if B[0] == A[0] else min(1, (t - A[0]) / (B[0] - A[0])); u = u * u * (3 - 2 * u) if B[0] - A[0] > .3 else u
                q = lambda f: Quaternion(V(f[2][0]), rad(f[2][1])) if f[2] else Quaternion()
                move = move + (V(A[1]).lerp(V(B[1]), u)) * model.scale
                ang = (A[2][1] if A[2] else 0) * (1 - u) + (B[2][1] if B[2] else 0) * u
                ax = (A[2] or B[2] or ((0, 0, 1), 0))[0]; turn = Quaternion(V(ax), rad(ang))
                if len(A) > 3 and A[3] and B[3]: size = V(A[3]).lerp(V(B[3]), u)
        ob.location = base + move; ob.rotation_mode = 'QUATERNION'; ob.rotation_quaternion = turn; ob.scale = size
    bpy.context.view_layer.update()


def studio(model, lo, hi):
    """Soft boxes over a light room, sized to the subject."""
    sc = bpy.context.scene; size = (hi - lo).length; mid = (lo + hi) / 2
    w = bpy.data.worlds.new('room'); sc.world = w; w.use_nodes = True; nt = w.node_tree
    bg = nt.nodes['Background']; co = nt.nodes.new('ShaderNodeTexCoord'); sp = nt.nodes.new('ShaderNodeSeparateXYZ'); rmp = nt.nodes.new('ShaderNodeValToRGB')
    nt.links.new(co.outputs['Generated'], sp.inputs[0])
    mr = nt.nodes.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = -1; nt.links.new(sp.outputs[2], mr.inputs['Value']); nt.links.new(mr.outputs[0], rmp.inputs[0])
    e = rmp.color_ramp.elements; e[0].position = .35; e[0].color = (.30, .31, .33, 1); e[1].position = .8; e[1].color = (.95, .97, 1, 1); m = e.new(.5); m.color = (.62, .65, .69, 1)
    nt.links.new(rmp.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = .55
    def area(az, el, dist, sx, sy, power, col=(1, 1, 1)):
        l = bpy.data.lights.new('soft', 'AREA'); l.shape = 'RECTANGLE'; l.size = sx * size; l.size_y = sy * size; l.energy = power * size * size; l.color = col
        o = bpy.data.objects.new('soft', l); sc.collection.objects.link(o)
        a, b = rad(az + model.cam['az']), rad(el); p = mid + V((cos(a) * cos(b), sin(a) * cos(b), sin(b))) * dist * size
        o.location = p; o.rotation_euler = (mid - p).to_track_quat('-Z', 'Y').to_euler()
    area(48, 52, 1.5, 1.1, 1.1, 30)
    area(-62, 24, 1.6, .5, 1.5, 13, (.93, .96, 1))
    area(165, 40, 1.6, 1.4, .5, 22, (1, .97, .92))
    if model.cam.get('fill'): area(6, 12, 1.5, 1.3, 1.3, 26 * model.cam['fill'])  # a deep open box needs light from the front
    bpy.ops.mesh.primitive_plane_add(size=size * 9, location=(mid.x, mid.y, lo.z - 0.0005 * size)); f = bpy.context.object; f.name = 'floor'; f.is_shadow_catcher = True
    return f


def render(model, path, W, H, spp):
    sc = bpy.context.scene; r = sc.render
    r.engine = 'CYCLES'; cy = sc.cycles; cy.samples = spp; cy.use_adaptive_sampling = True; cy.adaptive_threshold = .03; cy.use_denoising = True
    cy.max_bounces = 6; cy.diffuse_bounces = 3; cy.glossy_bounces = 4; cy.transmission_bounces = 6; cy.transparent_max_bounces = 10; cy.caustics_reflective = False; cy.caustics_refractive = False; cy.sample_clamp_indirect = 4
    r.film_transparent = True; r.resolution_x = W; r.resolution_y = H; r.resolution_percentage = 100
    sc.view_settings.view_transform = 'Khronos PBR Neutral'; sc.view_settings.look = 'None'; sc.view_settings.exposure = .12
    r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; r.filepath = path
    bpy.ops.render.render(write_still=True)


def place_camera(model, pos, q):
    sc = bpy.context.scene
    if not sc.camera:
        cd = bpy.data.cameras.new('cam'); co = bpy.data.objects.new('cam', cd); sc.collection.objects.link(co); sc.camera = co
    cam = sc.camera; cam.data.sensor_fit = 'VERTICAL'; cam.data.angle = rad(model.cam['fov']); cam.data.clip_end = 1000; cam.data.clip_start = .01
    cam.location = pos; cam.rotation_mode = 'QUATERNION'; cam.rotation_quaternion = q
    bpy.context.view_layer.update(); return cam


def spots(model, cam):
    out = {}
    for key, p in model.parts.items():
        ob = model.objects[key]
        w = ob.matrix_world @ ((p.anchor - p.pivot) * model.scale if p.anchor else sum((V(c) for c in ob.bound_box), V()) / 8)
        u = world_to_camera_view(bpy.context.scene, cam, w); out[key] = [round(u.x, 4), round(1 - u.y, 4)]
    return out


def webp(src, dst, *, size=None, q=82):
    from PIL import Image
    im = Image.open(src).convert('RGBA')
    # The floor shadow fades out before the picture ends.
    import numpy as np
    a = np.asarray(im).copy(); h, w = a.shape[:2]
    e = lambda n: np.clip(np.minimum(np.arange(n), n - 1 - np.arange(n)) / (n * .09), 0, 1)
    m = np.minimum.outer(e(h), e(w)); m = m * m * (3 - 2 * m); dark = a[..., :3].max(axis=2) < 40; al = a[..., 3].astype(float)
    a[..., 3] = np.where(dark & (al < 215), al * m, al).astype('uint8'); im = Image.fromarray(a)
    if size: im = im.resize(size, Image.LANCZOS)
    im.save(dst, 'WEBP', quality=q, method=6, alpha_quality=85)


def atlas_and_ao(model, floor, px, spp, path):
    """UV1: every part unwrapped into one square; soft contact shading baked into it."""
    import numpy as np
    obs = list(model.objects.values()); fine = {}
    for ob in obs:
        me = ob.data; me.uv_layers.new(name='ao'); me.uv_layers['ao'].active = True
        a = np.empty(len(me.polygons), 'i'); me.attributes['small'].data.foreach_get('value', a); fine[ob.name] = a.astype(bool)
        me.polygons.foreach_set('select', ~fine[ob.name]); me.update()
    big = [ob for ob in obs if not fine[ob.name].all()]
    bpy.context.scene.tool_settings.use_uv_select_sync = False
    bpy.ops.object.select_all(action='DESELECT')
    for ob in big: ob.select_set(True)
    bpy.context.view_layer.objects.active = big[0]
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_mode(type='FACE')
    bpy.ops.uv.smart_project(angle_limit=rad(66), island_margin=0.0015, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(margin=0.002, rotate=True, scale=True, shape_method='AABB')
    bpy.ops.object.mode_set(mode='OBJECT')
    # Fasteners and print all point at one texel, kept at a single soft tone.
    for ob in obs:
        me = ob.data; uv = me.uv_layers['ao'].uv; a = np.empty(len(uv) * 2, 'f'); uv.foreach_get('vector', a); a = a.reshape(-1, 2) * .985 + .012
        ls = np.empty(len(me.polygons), 'i'); lt = np.empty(len(me.polygons), 'i'); me.polygons.foreach_get('loop_start', ls); me.polygons.foreach_get('loop_total', lt)
        mask = np.repeat(fine[ob.name], lt); a[mask] = .003; uv.foreach_set('vector', a.ravel())
    img = bpy.data.images.new('ao', px, px, alpha=False, float_buffer=False); img.colorspace_settings.name = 'Non-Color'; img.generated_color = (1, 1, 1, 1)
    # Baked on plain material twins so clear covers still shade what they cover.
    twin = bpy.data.materials.new('bake'); twin.use_nodes = True; nt = twin.node_tree
    node = nt.nodes.new('ShaderNodeTexImage'); node.image = img; um = nt.nodes.new('ShaderNodeUVMap'); um.uv_map = 'ao'; nt.links.new(um.outputs[0], node.inputs[0]); nt.nodes.active = node; node.select = True
    keep = {}; clear = {n for n in model.mats if __import__('kit').MATERIALS[n].get('alpha')}
    for ob in obs:
        keep[ob.name] = [m.name if m else None for m in ob.data.materials]
        ob.visible_diffuse = not all(n in clear for n in keep[ob.name] if n)
        for i in range(len(ob.data.materials)): ob.data.materials[i] = twin
    sc = bpy.context.scene; lo, hi = bounds(obs)
    sc.world.light_settings.distance = (hi - lo).length * .28
    sc.render.engine = 'CYCLES'; sc.cycles.samples = spp; sc.render.bake.margin = 5; sc.cycles.use_denoising = False
    floor.is_shadow_catcher = False
    bpy.ops.object.select_all(action='DESELECT')
    for ob in big: ob.select_set(True)
    bpy.context.view_layer.objects.active = big[0]
    bpy.ops.object.bake(type='AO', use_clear=False, margin=5)
    img.filepath_raw = path; img.file_format = 'PNG'; img.save()
    from PIL import Image, ImageFilter
    im = Image.open(path).convert('L').filter(ImageFilter.GaussianBlur(.9)); w = max(4, px // 128); im.paste(212, (0, px - w, w, px)); im.save(path)
    for ob in obs:
        for i, n in enumerate(keep[ob.name]): ob.data.materials[i] = model.mats.get(n)
        ob.visible_diffuse = True; ob.data.uv_layers['grain'].active = True; ob.data.uv_layers['grain'].active_render = True
    floor.is_shadow_catcher = True


def build(key, draft=False, only=None):
    t0 = time.time(); os.makedirs(TMP, exist_ok=True); os.makedirs(OUT_MODELS, exist_ok=True); os.makedirs(OUT_IMAGES, exist_ok=True)
    mod = importlib.import_module(f'parts.{key.replace("-", "_")}'); model = mod.build(); model.key = key; model.finish()
    obs = list(model.objects.values()); lo, hi = bounds(obs); floor = studio(model, lo, hi) if only != 'data' else None
    tris = sum(len(p.vertices) - 2 for ob in obs for p in ob.data.polygons)
    aspect = model.cam['aspect']; pos, target, q = camera_for(model, obs, aspect)
    dims = lambda a, n: (n, round(n / a / 2) * 2) if a >= 1 else (round(n * a / 2) * 2, n)
    mine = f'{OUT_MODELS}/{key}.json'; views = read_views()
    old = {**(json.load(open(mine)) if os.path.exists(mine) else {}), **views.get(key, {})}; clock = lambda what: print(f'  {what} {time.time() - t0:.0f}s', flush=True)
    k = model.scale
    e = {'scale': k, 'camera': {'pos': yup(pos), 'target': yup(target), 'fov': model.cam['fov'], **({'aspect': aspect} if aspect != 4 / 3 else {})}, 'min': yup(lo), 'max': yup(hi), 'ghost': model.ghost, 'parts': {}, 'clips': {}}
    for a in range(3):
        if e['min'][a] > e['max'][a]: e['min'][a], e['max'][a] = e['max'][a], e['min'][a]
    for name, p in model.parts.items():
        ob = model.objects[name]
        c = (p.anchor - p.pivot) * k if p.anchor else sum((V(c) for c in ob.bound_box), V()) / 8
        e['parts'][name] = {'explode': yup(p.explode * k), 'anchor': yup(c), **({'parent': p.parent} if p.parent else {})}
    for name, (sec, tracks) in model.clips.items():
        e['clips'][name] = {'seconds': sec, 'tracks': {n: [frame(f, k) for f in tr] for n, tr in tracks.items()}}
    looks = {n: camera_for(model, [model.objects[x] for x in vw['nodes']], vw.get('aspect', 4 / 3), look=vw) for n, vw in model.views.items()}
    if looks: e['views'] = {n: {'pos': yup(vp), 'target': yup(vt), **{f: model.views[n][f] for f in ('aspect', 'hide') if f in model.views[n]}} for n, (vp, vt, _) in looks.items()}
    if not only or only == 'poster':
        spp = 20 if draft else 36; W, H = dims(aspect, 720 if draft else 1280)
        cam = place_camera(model, pos, q)
        rest = model.cam.get('pose'); 
        if rest: pose(model, 0, *rest)
        render(model, f'{TMP}/{key}.png', W, H, spp); e['spots'] = spots(model, cam); pose(model)
        for n, (vp, _, vq) in looks.items():
            cam = place_camera(model, vp, vq); away = [model.objects[x] for x in model.views[n].get('hide', [])]
            for ob in away: ob.hide_render = True
            render(model, f'{TMP}/{key}-{n}.png', *dims(model.views[n].get('aspect', 4 / 3), 720 if draft else 1280), spp); e.setdefault('viewSpots', {})[n] = {k_: v for k_, v in spots(model, cam).items() if 0 <= v[0] <= 1 and 0 <= v[1] <= 1}
            for ob in away: ob.hide_render = False
        if any(p.explode.length for p in model.parts.values()):
            pose(model, 1); p2, t2, q2 = camera_for(model, obs, aspect); cam = place_camera(model, p2, q2)
            low = bounds(obs)[0].z; floor.location.z = low - .0005 * (hi - lo).length
            e['open'] = {'pos': yup(p2), 'target': yup(t2)}
            render(model, f'{TMP}/{key}-parts.png', W, H, spp); e['openSpots'] = spots(model, cam); pose(model); floor.location.z = lo.z - .0005 * (hi - lo).length
    else:
        for f in ('spots', 'open', 'openSpots', 'viewSpots'):
            if f in old: e[f] = old[f]
    clock('pictures')
    if not draft and (not only or only == 'glb'):
        atlas_and_ao(model, floor, model.cam.get('ao', 1024), 24, f'{TMP}/{key}-ao.png'); clock('shading')
        import numpy as np
        for ob in obs:  # only a rope needs its own grain direction: the site projects the rest
            uv = ob.data.uv_layers['grain'].uv; a = np.empty(len(uv) * 2, 'f'); uv.foreach_get('vector', a)
            roped = any(m and m.name == 'rope' for m in ob.data.materials)
            uv.foreach_set('vector', np.clip(a / GRAIN + .5, 0, 1).astype('f') if roped else np.zeros(len(a), 'f'))
        bpy.ops.object.select_all(action='DESELECT')
        for ob in obs: ob.select_set(True)
        for m in model.mats.values():  # names only: the site has the same library
            m.node_tree.nodes.clear()
        bpy.ops.export_scene.gltf(filepath=f'{TMP}/{key}.glb', use_selection=True, export_apply=False, export_yup=True, export_texcoords=True, export_normals=True, export_tangents=False, export_materials='EXPORT', export_animations=False, export_extras=False, export_cameras=False, export_lights=False)
        dst = f'{OUT_MODELS}/{key}.glb'
        subprocess.run(['node', os.path.join(HERE, 'pack.mjs'), f'{TMP}/{key}.glb', dst], check=True)
        from PIL import Image
        Image.open(f'{TMP}/{key}-ao.png').convert('L').save(f'{OUT_MODELS}/{key}-ao.webp', 'WEBP', quality=72, method=6)
        import hashlib
        clock('web file'); e['v'] = hashlib.sha1(open(dst, 'rb').read() + open(f'{OUT_MODELS}/{key}-ao.webp', 'rb').read()).hexdigest()[:8]; e['kb'] = round((os.path.getsize(dst) + os.path.getsize(f'{OUT_MODELS}/{key}-ao.webp')) / 1024)
    elif 'v' in old: e['v'], e['kb'] = old['v'], None
    if not draft:
        if not only or only == 'poster':
            webp(f'{TMP}/{key}.png', f'{OUT_IMAGES}/{key}-s.webp', size=dims(aspect, 320), q=74)
            for s, a in [('', aspect)] + ([('-parts', aspect)] if 'open' in e else []) + [(f'-{n}', vw.get('aspect', 4 / 3)) for n, vw in model.views.items()]:
                webp(f'{TMP}/{key}{s}.png', f'{OUT_IMAGES}/{key}{s}.webp', size=dims(a, 1200))
                webp(f'{TMP}/{key}{s}.png', f'{OUT_IMAGES}/{key}{s}-m.webp', size=dims(a, 800 if a >= 1 else 960), q=80)  # a phone's
        view = {f: e.pop(f) for f in ('spots', 'openSpots', 'viewSpots') if f in e}
        kb = e.pop('kb', None)
        json.dump(e, open(mine, 'w'), separators=(',', ':'))
        views = read_views(); views[key] = {'v': e.get('v', ''), **view}; write_views(views); e['kb'] = kb
    print(f'{key}: {len(model.parts)} parts, {tris:,} triangles, {e.get("kb", "-")} KB, {time.time() - t0:.0f}s', flush=True)


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]; draft = '--draft' in sys.argv
    only = next((a.split('=')[1] for a in sys.argv if a.startswith('--only=')), None)
    keys = args or sorted(f[:-3].replace('_', '-') for f in os.listdir(os.path.join(HERE, 'parts')) if f.endswith('.py') and not f.startswith('_'))
    if len(keys) == 1: build(keys[0], draft, only)
    else:
        for k in keys:  # one process each: Blender keeps its data between scenes
            subprocess.run([sys.executable, os.path.abspath(__file__), k] + [a for a in sys.argv[1:] if a.startswith('--')], check=True)
