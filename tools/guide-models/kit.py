"""Modelling kit for the maintenance guide's 3D parts (Blender as a Python module: `pip install bpy`).

Everything is written in millimetres, in one world frame (Z up). A model is a set of named parts; each part
becomes one mesh whose origin is its pivot, so the website can explode, move and highlight it by name.
See README.md for the pipeline.
"""
import json, math, os
import bpy, bmesh
from math import cos, pi, radians as rad, sin
from mathutils import Matrix, Quaternion, Vector as V

HERE = os.path.dirname(os.path.abspath(__file__))
MATERIALS = json.load(open(os.path.join(HERE, '..', '..', 'frontend-client', 'lib', 'guide3d', 'materials.json')))  # one library for the pictures and the site
AXIS = {'z': Matrix.Identity(4), 'x': Matrix.Rotation(rad(90), 4, 'Y'), 'y': Matrix.Rotation(rad(-90), 4, 'X')}


def rot(r):
    """Degrees round x, then y, then z."""
    return Matrix.Rotation(rad(r[2]), 4, 'Z') @ Matrix.Rotation(rad(r[1]), 4, 'Y') @ Matrix.Rotation(rad(r[0]), 4, 'X')


def arc(cx, cy, r, a0, a1, n=12):
    return [(cx + r * cos(rad(a0 + (a1 - a0) * i / n)), cy + r * sin(rad(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


def rrect(w, h, r, n=5, cx=0, cy=0):
    """Rounded rectangle outline, centred."""
    x, y = w / 2 - r, h / 2 - r
    out = []
    for sx, sy, a in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        out += arc(cx + sx * x, cy + sy * y, r, a, a + 90, n)
    return out


class Part:
    def __init__(self, model, key, pivot, explode, parent):
        self.model, self.key, self.pivot, self.explode, self.parent = model, key, V(pivot), V(explode), parent
        self.prims = []  # (object, bevel mm, bevel segments, sharp angle)
        self.anchor = None
        self.small = False  # bolts, springs, print: too fine for the shading map

    # -- low level
    def _obj(self, bm, mat, b, seg=2, sharp=38):
        me = bpy.data.meshes.new(self.key); me['small'] = int(self.small)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(me); bm.free()
        ob = bpy.data.objects.new(self.key, me)
        bpy.context.scene.collection.objects.link(ob)
        me.materials.append(self.model.material(mat))
        self.prims.append([ob, b, seg, sharp])
        return ob

    def _place(self, bm, at, r=(0, 0, 0), ax='z'):
        bm.transform(Matrix.Translation(V(at)) @ rot(r) @ AXIS[ax])

    # -- solids
    def box(self, size, at, mat, b=1.0, r=(0, 0, 0), seg=2):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        bm.transform(Matrix.Diagonal((*size, 1)))
        self._place(bm, at, r)
        return self._obj(bm, mat, b, seg)

    def cyl(self, rad_, h, at, ax='z', mat='steel', b=0.8, n=48, r2=None, r=(0, 0, 0), seg=2):
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=rad_, radius2=rad_ if r2 is None else r2, depth=h)
        self._place(bm, at, r, ax)
        return self._obj(bm, mat, b, seg)

    def lathe(self, profile, at, ax='z', mat='steel', n=64, a0=0, a1=360, b=0.6, r=(0, 0, 0), seg=2, sharp=30):
        """Closed (r, z) outline turned round the axis; a partial turn is capped."""
        bm = bmesh.new(); full = abs(a1 - a0) >= 359.9
        steps = n if full else max(2, round(n * abs(a1 - a0) / 360))
        rings = []
        for i in range(steps if full else steps + 1):
            a = rad(a0 + (a1 - a0) * i / steps)
            rings.append([bm.verts.new((p[0] * cos(a), p[0] * sin(a), p[1])) for p in profile])
        m = len(profile)
        for i in range(steps):
            A, B = rings[i], rings[(i + 1) % len(rings)]
            for j in range(m):
                k = (j + 1) % m
                vs = [A[j], B[j], B[k], A[k]]
                if profile[j][0] < 1e-6 and profile[k][0] < 1e-6: continue
                try: bm.faces.new(vs)
                except ValueError: pass
        if not full:
            for ring in (rings[0], rings[-1]): bm.faces.new(ring)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
        self._place(bm, at, r, ax)
        return self._obj(bm, mat, b, seg, sharp)

    def tube(self, ro, ri, h, at, ax='z', mat='steel', b=0.6, n=48, a0=0, a1=360, r=(0, 0, 0)):
        return self.lathe([(ri, -h / 2), (ro, -h / 2), (ro, h / 2), (ri, h / 2)], at, ax, mat, n, a0, a1, b, r)

    def ext(self, pts, depth, at, ax='z', mat='steel', b=0.8, r=(0, 0, 0), holes=(), seg=2):
        """2D outline (in the plane across `ax`: z→(x,y), x→(y,z), y→(x,z)) extruded, centred on `at`."""
        bm = bmesh.new()
        def place(u, v, w):
            return {'z': (u, v, w), 'x': (w, u, v), 'y': (u, w, v)}[ax]
        lo = [bm.verts.new(place(u, v, -depth / 2)) for u, v in pts]
        hi = [bm.verts.new(place(u, v, depth / 2)) for u, v in pts]
        bm.faces.new(lo); bm.faces.new(hi)
        n = len(pts)
        for i in range(n): bm.faces.new((lo[i], lo[(i + 1) % n], hi[(i + 1) % n], hi[i]))
        bm.transform(Matrix.Translation(V(at)) @ rot(r))
        ob = self._obj(bm, mat, b, seg)
        for hx, hy, hr in holes:
            c = V(at) + rot(r).to_3x3() @ V(place(hx, hy, 0))
            self.hole(hr, depth * 3, c, ax, r=r)
        return ob

    def sweep(self, pts, rad_, mat, n=10, res=6, closed=False, straight=False, strands=8):
        """A round cable, bar or rope along points (a smooth curve through them unless `straight`)."""
        P = [V(p) for p in pts]
        if not straight and len(P) > 2:
            Q = []; m = len(P)
            for i in range(m if closed else m - 1):
                g = lambda j: P[j % m] if closed else P[min(max(j, 0), m - 1)]
                p0, p1, p2, p3 = g(i - 1), g(i), g(i + 1), g(i + 2)
                for q in range(res):
                    t = q / res
                    Q.append(.5 * ((2 * p1) + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
            if not closed: Q.append(P[-1])
            P = Q
        m = len(P); bm = bmesh.new(); uvl = bm.loops.layers.uv.new('grain'); rings = []; L = [0]
        T = [((P[(i + 1) % m] if closed or i < m - 1 else P[i]) - (P[i - 1] if closed or i else P[i])).normalized() for i in range(m)]
        up = T[0].orthogonal().normalized()
        for i in range(m):
            if i: L.append(L[-1] + (P[i] - P[i - 1]).length); up = T[i - 1].rotation_difference(T[i]) @ up
            up = (up - T[i] * up.dot(T[i])).normalized(); side = T[i].cross(up)
            rings.append([bm.verts.new(P[i] + rad_ * (cos(2 * pi * j / n) * up + sin(2 * pi * j / n) * side)) for j in range(n)])
        lay = rad_ * 13 / strands  # a rope turns once in about 6.5 diameters
        for i in range(m if closed else m - 1):
            A, B = rings[i], rings[(i + 1) % m]; l0 = L[i]; l1 = L[i + 1] if i + 1 < m else L[i] + (P[0] - P[i]).length
            for j in range(n):
                f = bm.faces.new((A[j], A[(j + 1) % n], B[(j + 1) % n], B[j]))
                for lp, (u, v) in zip(f.loops, ((j, l0), (j + 1, l0), (j + 1, l1), (j, l1))):
                    lp[uvl].uv = (strands * u / n, v / lay) if mat == 'rope' else (u / n * rad_ * .0628, v * .01)
        if not closed:
            bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
        return self._obj(bm, mat, 0, 1, 60)

    def coil(self, ro, ri, h, at, ax='z', mat='copper', wire=2.2, n=56, a0=0, a1=360):
        """A winding: every turn of the outer layer is modelled."""
        k = max(3, round(h / wire)); w = h / k; pr = [(ri, -h / 2)]
        for i in range(k):
            z = -h / 2 + w * i
            pr += [(ro - w * .42, z), (ro - w * .1, z + w * .22), (ro, z + w * .5), (ro - w * .1, z + w * .78)]
        pr += [(ro - w * .42, h / 2), (ri, h / 2)]
        return self.lathe(pr, at, ax, mat, n, a0, a1, 0, sharp=70)

    def spring(self, r_, wire, h, turns, at, ax='z', mat='steel_dark', n=8, per=18):
        k = int(turns * per); pts = []
        for i in range(k + 1):
            t = i / k; a = 2 * pi * turns * t
            # Ground, closed ends.
            e = min(1, min(t, 1 - t) * turns / 1.2)
            z = -h / 2 + wire + (h - 2 * wire) * (t if e >= 1 else t)
            pts.append(V((r_ * cos(a), r_ * sin(a), z)))
        m = Matrix.Translation(V(at)) @ AXIS[ax]
        was, self.small = self.small, True
        ob = self.sweep([m @ p for p in pts], wire, mat, n=n, straight=True); self.small = was; return ob

    def bolt(self, d, at, ax='z', way=1, head='hex', l=0, washer=True, mat='zinc', r=(0, 0, 0)):
        """A bolt seated at `at`, its head standing out along `way` of the axis; `l` = shank below the seat."""
        m = Matrix.Translation(V(at)) @ rot(r) @ AXIS[ax] @ (Matrix.Identity(4) if way > 0 else Matrix.Rotation(pi, 4, 'X'))
        was, self.small = self.small, True
        t = 0
        def put(bm, b, mt=mat, s=2):
            bm.transform(m); self._obj(bm, mt, b, s)
        def cone(r1, h, z, n, r2=None):
            bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r1, radius2=r1 if r2 is None else r2, depth=h)
            bm.transform(Matrix.Translation((0, 0, z + h / 2))); return bm
        if washer: put(cone(d * 1.05, d * .16, 0, 20), .05 * d, s=1); t = d * .16
        if head == 'hex': put(cone(d * .92, d * .64, t, 6), .07 * d, s=1)
        elif head == 'cap':
            put(cone(d * .78, d, t, 20), .08 * d, s=1); put(cone(d * .42, .02 * d, t + d, 6), 0, 'print_black', 1)
        elif head == 'pan': 
            put(cone(d * .95, d * .5, t, 18, d * .7), .1 * d, s=1)
            bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bm.transform(Matrix.Translation((0, 0, t + d * .5)) @ Matrix.Diagonal((d * 1.3, d * .2, d * .12, 1))); put(bm, 0, 'print_black', 1)
        if l: put(cone(d / 2, l, -l, 16), .06 * d, s=1)
        self.small = was

    def nut(self, d, at, ax='z', mat='zinc', h=None):
        was, self.small = self.small, True
        self.cyl(d * .92, h or d * .8, at, ax, mat, b=.07 * d, n=6, seg=1); self.small = was

    def text(self, s, size, at, face='-y', mat='print_black', depth=0.15, r=0, align='CENTER'):
        cu = bpy.data.curves.new('t', 'FONT'); cu.body = s; cu.size = size; cu.extrude = depth; cu.align_x = align; cu.align_y = 'CENTER'; cu.resolution_u = 2
        ob = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(ob)
        me = bpy.data.meshes.new_from_object(ob); bpy.data.objects.remove(ob)
        for u in list(me.uv_layers): me.uv_layers.remove(u)
        # Upright text facing the reader on each side.
        base = {'-y': (90, 0, 0), 'y': (90, 0, 180), 'x': (90, 0, 90), '-x': (90, 0, -90), 'z': (0, 0, 0)}[face]
        me.transform(Matrix.Translation(V(at)) @ rot(base) @ Matrix.Rotation(rad(r), 4, 'Z'))
        me['small'] = 1
        ob = bpy.data.objects.new('t', me); bpy.context.scene.collection.objects.link(ob)
        me.materials.clear(); me.materials.append(self.model.material(mat)); self.prims.append([ob, 0, 1, 30])
        return ob

    # -- cuts, on the last solid made
    def _cut(self, bm, last=-1):
        ob = self.prims[last][0]
        me = bpy.data.meshes.new('cut'); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
        c = bpy.data.objects.new('cut', me); bpy.context.scene.collection.objects.link(c)
        md = ob.modifiers.new('cut', 'BOOLEAN'); md.object = c; md.operation = 'DIFFERENCE'; md.solver = 'EXACT'
        self.model.apply(ob); bpy.data.objects.remove(c)

    def hole(self, rad_, h, at, ax='z', r=(0, 0, 0), n=32, last=-1):
        bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=rad_, radius2=rad_, depth=h)
        self._place(bm, at, r, ax); self._cut(bm, last)

    def cutbox(self, size, at, r=(0, 0, 0), last=-1):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bm.transform(Matrix.Diagonal((*size, 1)))
        self._place(bm, at, r); self._cut(bm, last)

    # -- repetition
    def ring(self, n, r_, at, ax='z', a0=0):
        """Points round a circle across the axis."""
        m = Matrix.Translation(V(at)) @ AXIS[ax]
        return [tuple(m @ V((r_ * cos(rad(a0 + 360 * i / n)), r_ * sin(rad(a0 + 360 * i / n)), 0))) for i in range(n)]

    def turn(self, deg, to):
        """Turns everything drawn so far round the z axis and moves it to `to`."""
        m = Matrix.Translation(V(to)) @ Matrix.Rotation(rad(deg), 4, 'Z')
        for ob, *_ in self.prims: ob.data.transform(m)
        if self.anchor: self.anchor = m @ self.anchor

    def mark(self, at):
        """Where this part's number sits (default: the middle of its shape)."""
        self.anchor = V(at)


class Model:
    def __init__(self, key, scale=0.01):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.key, self.scale, self.parts, self.mats, self.clips = key, scale, {}, {}, {}
        self.cam = dict(az=-35, el=18, fov=26, fit=1.0, aspect=4 / 3)
        self.ghost = []; self.views = {}

    def part(self, key, pivot=(0, 0, 0), explode=(0, 0, 0), parent=None):
        p = Part(self, key, pivot, explode, parent); self.parts[key] = p; return p

    def camera(self, **kw): self.cam.update(kw)

    def view(self, name, nodes, az=None, el=None, fit=1.0, **more):
        """A named close-up on some parts: its own camera, picture and numbers."""
        self.views[name] = dict(nodes=nodes, az=self.cam['az'] if az is None else az, el=self.cam['el'] if el is None else el, fit=fit, **more)

    def clip(self, name, seconds, tracks):
        """tracks: part → [(t, move mm (x,y,z), (axis, degrees) or None, stretch (x,y,z), glow 0..1), …]; later ones optional."""
        self.clips[name] = (seconds, tracks)

    def apply(self, ob):
        dg = bpy.context.evaluated_depsgraph_get(); dg.update()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
        old = ob.data; ob.modifiers.clear(); ob.data = me
        if old.users == 0: bpy.data.meshes.remove(old)

    def material(self, name):
        if name in self.mats: return self.mats[name]
        d = MATERIALS[name]; m = bpy.data.materials.new(name); m.use_nodes = True
        nt = m.node_tree; p = nt.nodes['Principled BSDF']
        c = [int(d['color'][i:i + 2], 16) / 255 for i in (1, 3, 5)]
        lin = [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c]
        p.inputs['Base Color'].default_value = (*lin, 1)
        p.inputs['Metallic'].default_value = d['metal']; p.inputs['Roughness'].default_value = d['rough']
        if d.get('coat'): p.inputs['Coat Weight'].default_value = d['coat']; p.inputs['Coat Roughness'].default_value = .12
        if d.get('glow'):
            p.inputs['Emission Color'].default_value = (*lin, 1); p.inputs['Emission Strength'].default_value = d['glow']
        if d.get('alpha'):
            p.inputs['Alpha'].default_value = d['alpha']
        if d.get('bump'):
            kind = d['bump']; u = 0.01 / self.scale  # texture sizes follow the model's scale
            co = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping'); bp = nt.nodes.new('ShaderNodeBump')
            nt.links.new(co.outputs['UV'], mp.inputs['Vector'])
            if kind == 'rope':
                sp = nt.nodes.new('ShaderNodeSeparateXYZ'); ad = nt.nodes.new('ShaderNodeMath'); mu = nt.nodes.new('ShaderNodeMath'); si = nt.nodes.new('ShaderNodeMath'); tx = nt.nodes.new('ShaderNodeMath')
                mu.operation = 'MULTIPLY'; mu.inputs[1].default_value = pi; si.operation = 'SINE'; tx.operation = 'ABSOLUTE'
                nt.links.new(mp.outputs['Vector'], sp.inputs[0]); nt.links.new(sp.outputs[0], ad.inputs[0]); nt.links.new(sp.outputs[1], ad.inputs[1])
                nt.links.new(ad.outputs[0], mu.inputs[0]); nt.links.new(mu.outputs[0], si.inputs[0]); nt.links.new(si.outputs[0], tx.inputs[0]); out = tx.outputs[0]
            else:
                tx = nt.nodes.new('ShaderNodeTexNoise'); tx.inputs['Detail'].default_value = 3
                tx.inputs['Scale'].default_value = {'cast': 26, 'fine': 60, 'brushed': 40}[kind]
                if kind == 'brushed': mp.inputs['Scale'].default_value = (.06, 3, 1)
                out = tx.outputs['Fac']
                rr = nt.nodes.new('ShaderNodeMapRange'); rr.inputs['To Min'].default_value = max(0, d['rough'] - .07); rr.inputs['To Max'].default_value = min(1, d['rough'] + .07)
                nt.links.new(out, rr.inputs['Value']); nt.links.new(rr.outputs['Result'], p.inputs['Roughness'])
            if kind != 'rope': nt.links.new(mp.outputs['Vector'], tx.inputs['Vector'])
            nt.links.new(out, bp.inputs['Height'])
            bp.inputs['Strength'].default_value = 1 if kind == 'rope' else min(1, d['amount'] * .35); bp.inputs['Distance'].default_value = .035 if kind == 'rope' else .012
            nt.links.new(bp.outputs['Normal'], p.inputs['Normal'])
        self.mats[name] = m; return m

    # -- parts → one clean mesh each
    def finish(self):
        k = self.scale; out = {}
        for key, p in self.parts.items():
            if not p.prims: raise SystemExit(f'{self.key}: empty part {key}')
            obs = []
            for ob, b, seg, sharp in p.prims:
                small = ob.data.get('small', 0)
                if b:
                    md = ob.modifiers.new('b', 'BEVEL'); md.width = b; md.segments = seg; md.limit_method = 'ANGLE'; md.angle_limit = rad(32); md.use_clamp_overlap = True
                    self.apply(ob)
                me = ob.data; me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.set_sharp_from_angle(angle=rad(sharp + 8))
                if b:
                    md = ob.modifiers.new('w', 'WEIGHTED_NORMAL'); md.keep_sharp = True; md.weight = 60
                    self.apply(ob)
                if 'grain' not in ob.data.uv_layers: self._box_uv(ob.data)
                at = ob.data.attributes.new('small', 'INT', 'FACE'); at.data.foreach_set('value', [small] * len(ob.data.polygons))
                obs.append(ob)
            bpy.ops.object.select_all(action='DESELECT')
            for ob in obs: ob.select_set(True)
            bpy.context.view_layer.objects.active = obs[0]
            if len(obs) > 1: bpy.ops.object.join()
            ob = bpy.context.view_layer.objects.active; ob.name = key; ob.data.name = key
            ob.data.transform(Matrix.Scale(k, 4) @ Matrix.Translation(-p.pivot)); ob.location = p.pivot * k
            out[key] = ob
        for key, p in self.parts.items():
            if p.parent:
                out[key].parent = out[p.parent]; out[key].matrix_parent_inverse = out[p.parent].matrix_world.inverted()
        bpy.context.view_layer.update()
        self.objects = out
        return out

    def _box_uv(self, me):
        """UV0: 100 mm = 1, projected from the side each face looks at (for the grain of the finish)."""
        uv = me.uv_layers.get('grain') or me.uv_layers.new(name='grain')
        co = me.vertices
        for f in me.polygons:
            n = f.normal; a = max(range(3), key=lambda i: abs(n[i]))
            i, j = [(1, 2), (0, 2), (0, 1)][a]
            for li in f.loop_indices:
                c = co[me.loops[li].vertex_index].co
                uv.data[li].uv = (c[i] * .01, c[j] * .01)
