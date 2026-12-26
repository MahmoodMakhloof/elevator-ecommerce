/**
 * The guide's 3D part on a canvas: turn it, take it apart, run it, and light up one part with the rest gone to
 * glass. Loaded only when a part comes into view (three.js is heavy); draws only when something changes.
 */
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import LIBRARY from './materials.json'
import { clipPoses, fovFor, nodesOf, smooth } from './motion'
import { Occluder } from './occluder'
import type { ModelData, Shot, Vec3 } from './types'

type Finish = { color: string; metal: number; rough: number; coat?: number; alpha?: number; glow?: number; bump?: string; amount?: number }
const FINISHES = LIBRARY as Record<string, Finish>
const v3 = (a: Vec3) => new THREE.Vector3(a[0], a[1], a[2])
/** A rope's UVs travel squeezed into 0..1 (build.py, GRAIN). */
const GRAIN = 64
const BLUE = new THREE.Color('#0a6fe8')
/** Current through a coil, a switch that has acted. */
const AMBER = new THREE.Color('#ff9f1f')
const WIDE = 4 / 3

/* ------------------------------------------------- a start that lets the page breathe */

/** Gives the page a turn: a tap or a scroll in the middle of the preparation is answered. */
const pause = (ms = 0) => new Promise<void>((done) => setTimeout(done, ms))

/** Waits until the graphics chip has done what it was given. Asking it anything before that would hold the whole page. */
async function settled(renderer: THREE.WebGLRenderer) {
  const gl = renderer.getContext() as WebGL2RenderingContext
  const mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
  gl.flush()
  if (!mark) return pause()
  for (let i = 0; i < 250; i++) {
    await pause(i ? 16 : 0)
    if (gl.clientWaitSync(mark, 0, 0) !== gl.TIMEOUT_EXPIRED) break
  }
  gl.deleteSync(mark)
}

/* ------------------------------------------------------------- finishes */

const GRAIN_PX = 256
/** Kept from one part to the next. */
const grains = new Map<string, Uint8Array<ArrayBuffer>>()

/** Small tileable normal maps for the grain of each finish. */
function grainPixels(kind: string): Uint8Array<ArrayBuffer> {
  const n = GRAIN_PX
  const h = new Float32Array(n * n)
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  if (kind === 'rope') {
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] = Math.abs(Math.sin(Math.PI * ((x + y) / n))) * 3.2
  } else {
    // Value noise in a few octaves; the brushed one is stretched along u.
    const oct = kind === 'cast' ? [[24, 1], [48, 0.5], [96, 0.25]] : kind === 'brushed' ? [[128, 1]] : [[64, 1], [128, 0.5]]
    for (const [cells, amp] of oct) {
      const cx = kind === 'brushed' ? 4 : cells
      const grid = Array.from({ length: cx * cells }, rnd)
      for (let y = 0; y < n; y++) {
        const gy = (y / n) * cells, iy = Math.floor(gy), fy = smooth(gy - iy), a = iy * cx, b = ((iy + 1) % cells) * cx
        for (let x = 0; x < n; x++) {
          const gx = (x / n) * cx, ix = Math.floor(gx), fx = smooth(gx - ix), next = (ix + 1) % cx
          h[y * n + x] += amp * ((grid[a + ix] * (1 - fx) + grid[a + next] * fx) * (1 - fy) + (grid[b + ix] * (1 - fx) + grid[b + next] * fx) * fy)
        }
      }
    }
  }
  const px = new Uint8Array(n * n * 4)
  const k = kind === 'rope' ? 26 : 2.2
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const dx = (h[y * n + ((x + 1) % n)] - h[y * n + ((x - 1 + n) % n)]) * k
      const dy = (h[((y + 1) % n) * n + x] - h[((y - 1 + n) % n) * n + x]) * k
      const l = 1 / Math.sqrt(dx * dx + dy * dy + 1), at = (y * n + x) * 4
      px[at] = (-dx * l * 0.5 + 0.5) * 255
      px[at + 1] = (-dy * l * 0.5 + 0.5) * 255
      px[at + 2] = (l * 0.5 + 0.5) * 255
      px[at + 3] = 255
    }
  return px
}

function grain(kind: string): THREE.Texture {
  if (!grains.has(kind)) grains.set(kind, grainPixels(kind))
  const t = new THREE.DataTexture(grains.get(kind)!, GRAIN_PX, GRAIN_PX)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  if (kind === 'rope') t.repeat.set(GRAIN, GRAIN)
  t.generateMipmaps = true
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  t.anisotropy = 4
  t.needsUpdate = true
  return t
}

/**
 * The grain is laid on from the side each face looks at, in the part's own space (1 unit = 100 mm), so the files
 * need no texture coordinates for it. A rope keeps its own: its strands run along it.
 */
function projectGrain(m: THREE.MeshPhysicalMaterial, perUnit: number) {
  m.onBeforeCompile = (sh) => {
    const vary = '#include <common>\nvarying vec3 vGrainP;\nvarying vec3 vGrainN;'
    sh.uniforms.grainPerUnit = { value: perUnit }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', vary)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrainP = position * length( modelMatrix[ 0 ].xyz );\nvGrainN = normal;')
    const own = (chunk: string) => chunk.replaceAll('vNormalMapUv', 'grainUv')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `${vary}\nuniform float grainPerUnit;`)
      .replace(
        '#include <normal_fragment_begin>',
        `vec3 gn = abs( vGrainN );\nvec2 grainUv = ( gn.x > gn.y && gn.x > gn.z ? vGrainP.zy : gn.y > gn.z ? vGrainP.xz : vGrainP.xy ) * grainPerUnit;\n${own(THREE.ShaderChunk.normal_fragment_begin)}`,
      )
      .replace('#include <normal_fragment_maps>', own(THREE.ShaderChunk.normal_fragment_maps))
  }
  m.customProgramCacheKey = () => 'grain'
}

/** A light room with the same soft boxes as the pictures, so the canvas takes over from the picture unnoticed. */
function room(renderer: THREE.WebGLRenderer, azimuth: number): THREE.Texture {
  const s = new THREE.Scene()
  const shell = new THREE.Mesh(
    new THREE.SphereGeometry(20, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader:
        'varying vec3 d; void main(){ float y = normalize(d).y; vec3 c = mix(vec3(.20,.21,.225), vec3(.40,.42,.45), smoothstep(-.4,.05,y)); c = mix(c, vec3(.62,.64,.67), smoothstep(.0,.7,y)); gl_FragColor = vec4(c,1.); }',
    }),
  )
  s.add(shell)
  const soft = (az: number, el: number, w: number, h: number, power: number, color = '#ffffff') => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }))
    const a = azimuth + (az * Math.PI) / 180, e = (el * Math.PI) / 180
    m.position.set(Math.cos(a) * Math.cos(e), Math.sin(e), -Math.sin(a) * Math.cos(e)).multiplyScalar(10)
    m.lookAt(0, 0, 0)
    s.add(m)
  }
  soft(48, 52, 9, 9, 7)
  soft(-62, 24, 4, 11, 4.4, '#edf4ff')
  soft(165, 40, 11, 4, 5.6, '#fff7ea')
  const gen = new THREE.PMREMGenerator(renderer)
  // Half the usual size: its blur (0.02 rad) already holds less than that shows, and it costs a phone a third.
  const tex = gen.fromScene(s, 0.02, 0.1, 100, { size: 128 }).texture
  gen.dispose()
  s.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose()
      ;(o.material as THREE.Material).dispose()
    }
  })
  return tex
}

/** Contact shadow: the model seen from below, blurred onto the floor. */
class FloorShadow {
  readonly plane: THREE.Mesh
  private cam: THREE.OrthographicCamera
  private a: THREE.WebGLRenderTarget
  private b: THREE.WebGLRenderTarget
  private depth = new THREE.MeshDepthMaterial()
  private blur: THREE.ShaderMaterial
  private quad: THREE.Mesh
  private flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  constructor(private size: number, private height: number) {
    const px = 256
    this.a = new THREE.WebGLRenderTarget(px, px)
    this.b = new THREE.WebGLRenderTarget(px, px)
    this.cam = new THREE.OrthographicCamera(-size / 2, size / 2, size / 2, -size / 2, 0, height)
    this.cam.rotation.x = Math.PI / 2
    this.depth.depthTest = this.depth.depthWrite = false
    this.depth.side = THREE.DoubleSide
    this.depth.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );', 'gl_FragColor = vec4( vec3( 0.0 ), pow( 1.0 - fragCoordZ, 1.6 ) );')
    }
    this.blur = new THREE.ShaderMaterial({
      uniforms: { t: { value: null }, d: { value: new THREE.Vector2() } },
      vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy,0.,1.); }',
      fragmentShader:
        'uniform sampler2D t; uniform vec2 d; varying vec2 u; void main(){ float s = 0., w = 0.; for (int i=-8;i<=8;i++){ float k = exp(-float(i*i)/26.); s += texture2D(t, u + d*float(i)).a * k; w += k; } gl_FragColor = vec4(0.,0.,0., s/w); }',
      depthTest: false,
      depthWrite: false,
    })
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.blur)
    const m = new THREE.MeshBasicMaterial({ map: this.a.texture, transparent: true, opacity: 0.62, depthWrite: false, toneMapped: false })
    this.plane = new THREE.Mesh(new THREE.PlaneGeometry(size, size), m)
    this.plane.rotation.x = -Math.PI / 2
    this.plane.scale.y = -1
    this.plane.renderOrder = -1
  }
  place(x: number, y: number, z: number) {
    this.plane.position.set(x, y, z)
    this.cam.position.set(x, y - this.height * 0.001, z)
    this.cam.updateMatrixWorld()
  }
  draw(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
    const { background, environment } = scene
    const alpha = renderer.getClearAlpha()
    this.plane.visible = false
    scene.overrideMaterial = this.depth
    scene.background = scene.environment = null
    renderer.setClearAlpha(0)
    renderer.setRenderTarget(this.a)
    renderer.clear()
    renderer.render(scene, this.cam)
    scene.overrideMaterial = null
    for (const k of [1.6, 0.7]) {
      this.blur.uniforms.t.value = this.a.texture
      this.blur.uniforms.d.value.set((k * 3) / 256, 0)
      renderer.setRenderTarget(this.b)
      renderer.render(this.quad, this.flat)
      this.blur.uniforms.t.value = this.b.texture
      this.blur.uniforms.d.value.set(0, (k * 3) / 256)
      renderer.setRenderTarget(this.a)
      renderer.render(this.quad, this.flat)
    }
    renderer.setRenderTarget(null)
    renderer.setClearAlpha(alpha)
    scene.background = background
    scene.environment = environment
    this.plane.visible = true
  }
  dispose() {
    this.a.dispose(); this.b.dispose(); this.depth.dispose(); this.blur.dispose(); this.quad.geometry.dispose()
    this.plane.geometry.dispose()
    ;(this.plane.material as THREE.Material).dispose()
  }
}

/* --------------------------------------------------------------- viewer */

export interface Spot {
  key: string
  x: number
  y: number
  /** 0 behind something or out of the frame, 1 in plain sight. */
  shown: number
}

export interface ViewerEvents {
  /** Every drawn frame: where each part's number goes (CSS px). */
  spots?: (spots: Spot[]) => void
  /** The part tapped on the model, or null for the empty room round it. */
  pick?: (node: string | null) => void
  /** The clip's clock while it runs, and when it stops. */
  tick?: (t: number, running: boolean) => void
  lost?: () => void
}

export class PartViewer {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera: THREE.PerspectiveCamera
  private controls: OrbitControls
  private nodes = new Map<string, THREE.Object3D>()
  private rest = new Map<string, THREE.Vector3>()
  private shadow: FloorShadow | null = null
  private observer: ResizeObserver
  private raf = 0
  private last = 0
  private shadowDirty = true
  private open = 0
  private openTo = 0
  private lit: Set<string> | null = null
  private fade = 0
  private clip: string | null = null
  private time = 0
  private until = 0
  private running = false
  private flight: { from: THREE.Vector3; to: THREE.Vector3; fromT: THREE.Vector3; toT: THREE.Vector3; fromFit: number; toFit: number; t: number } | null = null
  /** The frame the present shot was fitted to. */
  private fit = WIDE
  /** Where «back» goes: the whole model or the close-up in hand. */
  private home: Shot
  private away = new Set<string>()
  private gone = new Map<string, number>()
  private ghost = 0
  private pins: Set<string> | null = null
  private hidden = new Map<string, number>()
  private checkAt = 0
  private still = true
  /** A finger is on the model: a still frame is not the end of the turn. */
  private held = false
  private ready = false
  private meshes: THREE.Mesh[] = []
  private trees = new Map<THREE.BufferGeometry, Occluder>()
  private readonly big: boolean
  private disposed = false
  private readonly calm = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

  private constructor(private host: HTMLElement, private model: ModelData, private on: ViewerEvents) {
    this.big = Object.keys(model.parts).length > 40
    this.home = model.camera
    this.fit = model.camera.aspect ?? WIDE
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: this.big ? 'high-performance' : 'low-power' })
    const r = this.renderer
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.big ? 1.75 : 2))
    r.toneMapping = THREE.NeutralToneMapping
    r.toneMappingExposure = 1.08
    r.shadowMap.enabled = true
    r.shadowMap.type = THREE.PCFShadowMap
    // Shadows are cast again only when something in the model moves, not when the reader turns it.
    r.shadowMap.autoUpdate = false
    this.camera = new THREE.PerspectiveCamera(model.camera.fov, 4 / 3, 0.05, 400)
    this.camera.position.copy(v3(model.camera.pos))
    this.controls = new OrbitControls(this.camera, r.domElement)
    const c = this.controls
    c.target.copy(v3(model.camera.target))
    c.enablePan = false
    c.enableDamping = !this.calm
    c.dampingFactor = 0.09
    c.rotateSpeed = 0.75
    c.minPolarAngle = 0.12
    c.maxPolarAngle = Math.PI * 0.62
    const far = (x: Shot) => v3(x.pos).distanceTo(v3(x.target))
    c.minDistance = Math.min(far(model.camera), ...Object.values(model.views ?? {}).map(far)) * (this.big ? 0.2 : 0.35)
    c.maxDistance = Math.max(far(model.camera), model.open ? far(model.open) : 0) * 1.4
    c.enableZoom = false
    c.addEventListener('change', () => this.touch())
    c.addEventListener('start', () => { this.flight = null; this.held = true })
    c.addEventListener('end', () => { this.held = false; this.touch() })
    host.appendChild(r.domElement)
    r.domElement.style.cssText = 'display:block;width:100%;height:100%;outline:none'
    // One finger up or down still scrolls the page.
    r.domElement.style.touchAction = 'pan-y'
    r.domElement.setAttribute('aria-hidden', 'true')
    r.domElement.addEventListener('webglcontextlost', this.lost)
    r.domElement.addEventListener('pointerdown', this.down)
    r.domElement.addEventListener('pointerup', this.up)
    this.observer = new ResizeObserver(() => this.resize())
    this.observer.observe(host)
  }

  static async create(host: HTMLElement, key: string, version: string, on: ViewerEvents = {}): Promise<PartViewer> {
    const base = `/models/guides/${key}`
    const model = (await (await fetch(`${base}.json?v=${version}`)).json()) as ModelData
    const loader = new GLTFLoader()
    loader.setMeshoptDecoder(MeshoptDecoder)
    const [gltf, ao] = await Promise.all([loader.loadAsync(`${base}.glb?v=${model.v}`), new THREE.TextureLoader().loadAsync(`${base}-ao.webp?v=${model.v}`)])
    const v = new PartViewer(host, model, on)
    ao.flipY = false
    ao.colorSpace = THREE.NoColorSpace
    try {
      await v.stage(gltf.scene, ao)
    } catch (e) {
      v.dispose()
      throw e
    }
    return v
  }

  /** In steps, with the page let through between them. The picture is on the screen until the last one is done. */
  private async stage(root: THREE.Group, ao: THREE.Texture) {
    const { model, scene, renderer } = this
    this.resize()
    const az = Math.atan2(-(model.camera.pos[2] - model.camera.target[2]), model.camera.pos[0] - model.camera.target[0])
    scene.environment = room(renderer, az)
    await settled(renderer)
    const bumps = new Map<string, THREE.Texture>()
    const made = new Map<string, THREE.MeshPhysicalMaterial>()
    const finish = (name: string) => {
      const hit = made.get(name)
      if (hit) return hit
      const f = FINISHES[name] ?? FINISHES.steel
      let shade = ao
      if (f.bump === 'rope') { shade = ao.clone(); shade.channel = 1 }
      const m = new THREE.MeshPhysicalMaterial({ color: f.color, metalness: f.metal, roughness: f.rough, aoMap: shade, aoMapIntensity: 1 })
      m.name = name
      if (f.coat) { m.clearcoat = f.coat; m.clearcoatRoughness = 0.14 }
      if (f.glow) { m.emissive.set(f.color); m.emissiveIntensity = f.glow * 0.5 }
      // Always in the blended pass: turning a part to glass must not wait for a new shader.
      m.transparent = true
      if (f.alpha) { m.opacity = f.alpha; m.depthWrite = false; m.side = THREE.DoubleSide; m.aoMap = null }
      if (f.bump) {
        if (!bumps.has(f.bump)) bumps.set(f.bump, grain(f.bump))
        m.normalMap = bumps.get(f.bump)!
        const k = f.bump === 'rope' ? 1.1 : (f.amount ?? 0.3) * (f.bump === 'fine' ? 0.2 : 0.28)
        m.normalScale.set(k, k)
        if (f.bump !== 'rope') projectGrain(m, (f.bump === 'cast' ? 1.1 : f.bump === 'fine' ? 4.5 : 2) * (0.01 / (model.scale ?? 0.01)))
      }
      made.set(name, m)
      return m
    }
    let turn = performance.now()
    for (const key of Object.keys(model.parts)) {
      const o = root.getObjectByName(key)
      if (!o) continue
      this.nodes.set(key, o)
      this.rest.set(key, o.position.clone())
      o.traverse((c) => {
        if (!(c instanceof THREE.Mesh)) return
        c.userData.node ??= key
        const name = (c.material as THREE.Material).name
        const own = finish(name).clone()
        own.onBeforeCompile = finish(name).onBeforeCompile
        own.customProgramCacheKey = finish(name).customProgramCacheKey
        c.material = own
        const clear = !!FINISHES[name]?.alpha
        c.castShadow = !clear
        c.receiveShadow = !clear
        if (clear) c.renderOrder = 2
      })
      if (performance.now() - turn > 12) { await pause(); turn = performance.now() }
    }
    // Children first claimed by their own part, not the parent's traversal.
    for (const [key, o] of this.nodes) o.traverse((c) => { if (c instanceof THREE.Mesh) { let p: THREE.Object3D | null = c; while (p && !this.nodes.has(p.name)) p = p.parent; c.userData.node = p?.name ?? key } })
    root.traverse((c) => { if (c instanceof THREE.Mesh && c.userData.node) this.meshes.push(c) })
    scene.add(root)
    const lo = v3(model.min), hi = v3(model.max)
    const size = hi.clone().sub(lo), mid = lo.clone().add(hi).multiplyScalar(0.5), reach = size.length()
    const key = new THREE.DirectionalLight('#ffffff', 1.5)
    const a = az + (48 * Math.PI) / 180, e = (52 * Math.PI) / 180
    key.position.copy(mid).add(new THREE.Vector3(Math.cos(a) * Math.cos(e), Math.sin(e), -Math.sin(a) * Math.cos(e)).multiplyScalar(reach * 1.5))
    key.target.position.copy(mid)
    key.castShadow = true
    key.shadow.mapSize.setScalar(this.big ? 2048 : 1024)
    const sc = key.shadow.camera
    sc.left = sc.bottom = -reach * 0.85
    sc.right = sc.top = reach * 0.85
    sc.near = 0.01
    sc.far = reach * 3.2
    key.shadow.bias = -0.0004
    key.shadow.normalBias = reach * 0.0022
    key.shadow.radius = 5
    scene.add(key, key.target)
    this.shadow = new FloorShadow(Math.max(size.x, size.z) * 2.1, size.y * 0.55)
    this.shadow.place(mid.x, lo.y - reach * 0.0006, mid.z)
    scene.add(this.shadow.plane)
    this.controls.update()
    turn = performance.now()
    for (const { geometry } of this.meshes) {
      if (!this.trees.has(geometry)) this.trees.set(geometry, new Occluder(geometry))
      if (performance.now() - turn > 12) { await pause(); turn = performance.now() }
    }
    await Promise.race([renderer.compileAsync(scene, this.camera), pause(6000)])
    this.shadow.draw(renderer, scene)
    await settled(renderer)
    this.ready = true
    this.draw(performance.now())
    await settled(renderer)
  }

  /* ---- what the page asks for */

  /** 0 assembled … 1 taken apart. */
  setOpen(to: 0 | 1) {
    if (to && this.clip) this.stop()
    this.openTo = to
    if (this.calm) this.open = to
    this.go(to && this.model.open ? { aspect: this.model.camera.aspect, ...this.model.open } : this.home)
    this.shadowDirty = true
    this.touch()
  }

  /** Flies to a named close-up, leaving out what stands in its way; null goes back to the whole model. */
  look(name: string | null) {
    this.home = (name && this.model.views?.[name]) || this.model.camera
    this.away = new Set(this.home.hide)
    if (this.openTo) this.openTo = 0
    this.go(this.home)
  }

  /** Flies to these pieces, from the side the reader is on or from a given one (degrees). */
  focus(keys: string[], from?: { az: number; el: number }) {
    const box = new THREE.Box3()
    for (const k of keys) for (const n of nodesOf(this.nodes.keys(), k)) { this.away.delete(n); box.expandByObject(this.nodes.get(n)!) }
    if (box.isEmpty()) return
    const ball = box.getBoundingSphere(new THREE.Sphere())
    const dir = this.camera.position.clone().sub(this.controls.target).normalize()
    if (from) {
      const a = (from.az * Math.PI) / 180, e = (from.el * Math.PI) / 180
      dir.set(Math.cos(a) * Math.cos(e), Math.sin(e), -Math.sin(a) * Math.cos(e))
    }
    // Room round the piece, so its neighbours still say where it is.
    const reach = Math.max(ball.radius * 1.9, v3(this.model.max).distanceTo(v3(this.model.min)) * 0.075)
    const d = Math.max(this.controls.minDistance, reach / Math.sin((this.model.camera.fov * Math.PI) / 360))
    this.fly(ball.center.clone().add(dir.multiplyScalar(d)), ball.center, 1)
  }

  /** Lights up these parts and turns the rest to glass; null brings everything back. */
  select(keys: string[] | null) {
    this.lit = keys?.length ? new Set(keys.flatMap((k) => nodesOf(this.nodes.keys(), k))) : null
    if (this.calm) this.fade = this.lit ? 1 : 0
    this.touch()
  }

  /** Which pieces carry a number: only these are followed. */
  setPins(keys: string[] | null) {
    this.pins = keys ? new Set(keys.flatMap((k) => nodesOf(this.nodes.keys(), k))) : null
    this.hidden.clear()
    this.checkAt = 0
    this.touch()
  }

  /** Runs a clip from `from` to `to` (seconds); the whole of it by default. */
  play(clip = 'work', from = 0, to?: number) {
    const c = this.model.clips[clip]
    if (!c) return
    if (this.openTo) { this.openTo = 0; this.go(this.home) }
    this.clip = clip
    this.time = from
    this.until = to ?? c.seconds
    this.running = true
    this.touch()
  }

  /** Holds a clip still at `t`. */
  hold(clip: string, t: number) {
    this.clip = clip
    this.time = t
    this.running = false
    this.touch()
  }

  stop() {
    this.clip = null
    this.running = false
    this.time = 0
    this.on.tick?.(0, false)
    this.touch()
  }

  reset() {
    this.select(null)
    this.stop()
    this.look(null)
    this.setOpen(0)
  }

  zoom(by: number) {
    const { camera, controls } = this
    const d = camera.position.clone().sub(controls.target)
    const l = THREE.MathUtils.clamp(d.length() * by, controls.minDistance, controls.maxDistance)
    this.fly(controls.target.clone().add(d.setLength(l)), controls.target.clone(), this.fit)
  }

  /** Full screen: the wheel, a pinch and every drag belong to the model. */
  setImmersive(on: boolean) {
    this.controls.enableZoom = on
    this.renderer.domElement.style.touchAction = on ? 'none' : 'pan-y'
  }

  private go(shot: Shot) {
    this.fly(v3(shot.pos), v3(shot.target), shot.aspect ?? WIDE)
  }

  private fly(to: THREE.Vector3, toT: THREE.Vector3, toFit: number) {
    if (this.calm) { this.camera.position.copy(to); this.controls.target.copy(toT); this.setFit(toFit); this.controls.update(); this.touch(); return }
    this.flight = { from: this.camera.position.clone(), to, fromT: this.controls.target.clone(), toT, fromFit: this.fit, toFit, t: 0 }
    this.touch()
  }

  private setFit(fit: number) {
    this.fit = fit
    this.camera.fov = fovFor(this.model.camera.fov, fit, this.camera.aspect)
    this.camera.updateProjectionMatrix()
  }

  /* ---- drawing */

  private touch() {
    if (!this.raf && this.ready && !this.disposed) this.raf = requestAnimationFrame(this.frame)
  }

  private frame = (now: number) => {
    this.raf = 0
    if (this.disposed) return
    const dt = Math.min(0.05, (now - (this.last || now)) / 1000)
    this.last = now
    let busy = false
    if (this.flight) {
      const f = this.flight
      f.t = Math.min(1, f.t + dt / 0.9)
      const u = smooth(f.t)
      // Turn round the target rather than cut through the model.
      const a = new THREE.Spherical().setFromVector3(f.from.clone().sub(f.fromT)), b = new THREE.Spherical().setFromVector3(f.to.clone().sub(f.toT))
      let dth = b.theta - a.theta
      if (dth > Math.PI) dth -= 2 * Math.PI
      if (dth < -Math.PI) dth += 2 * Math.PI
      const s = new THREE.Spherical(a.radius + (b.radius - a.radius) * u, a.phi + (b.phi - a.phi) * u, a.theta + dth * u)
      this.controls.target.lerpVectors(f.fromT, f.toT, u)
      this.camera.position.setFromSpherical(s).add(this.controls.target)
      this.camera.lookAt(this.controls.target)
      if (f.fromFit !== f.toFit) this.setFit(f.fromFit + (f.toFit - f.fromFit) * u)
      if (f.t >= 1) this.flight = null
      else busy = true
    }
    if (this.controls.update()) busy = true
    if (this.open !== this.openTo) {
      const step = dt / 0.85
      this.open = this.openTo > this.open ? Math.min(this.openTo, this.open + step) : Math.max(this.openTo, this.open - step)
      this.shadowDirty = true
      busy = true
    }
    const fadeTo = this.lit ? 1 : 0
    if (this.fade !== fadeTo) {
      this.fade = fadeTo > this.fade ? Math.min(1, this.fade + dt / 0.28) : Math.max(0, this.fade - dt / 0.28)
      busy = true
    }
    // Covers clear while the part works; what stands in the way of a close-up goes.
    const step = this.calm ? 1 : dt / 0.35
    const toward = (now: number, to: number) => (now < to ? Math.min(to, now + step) : Math.max(to, now - step))
    const ghostTo = this.clip ? 1 : 0
    if (this.ghost !== ghostTo) { this.ghost = toward(this.ghost, ghostTo); busy = true }
    for (const key of this.nodes.keys()) {
      const was = this.gone.get(key) ?? 0, to = this.away.has(key) && !this.lit?.has(key) ? 1 : 0
      if (was !== to) { this.gone.set(key, toward(was, to)); this.shadowDirty = true; busy = true }
    }
    if (this.running && this.clip) {
      this.time += dt
      if (this.time >= this.until) { this.time = this.until; this.running = false }
      else busy = true
      this.on.tick?.(this.time, this.running)
    }
    this.still = !busy && !this.held
    this.draw(now)
    if (busy) this.touch()
    else this.last = 0
  }

  private draw(now: number) {
    const { model } = this
    const poses = this.clip ? clipPoses(model, this.clip, this.time) : {}
    const o = smooth(this.open)
    for (const [key, node] of this.nodes) {
      const rest = this.rest.get(key)!, e = model.parts[key].explode, pose = poses[key]
      node.position.set(rest.x + e[0] * o + (pose?.p[0] ?? 0), rest.y + e[1] * o + (pose?.p[1] ?? 0), rest.z + e[2] * o + (pose?.p[2] ?? 0))
      if (pose) node.quaternion.setFromAxisAngle(v3(pose.axis).normalize(), (pose.deg * Math.PI) / 180)
      else node.quaternion.identity()
      const s = pose?.s ?? [1, 1, 1]
      node.scale.set(s[0], s[1], s[2])
    }
    const covers = this.ghost > 0 ? new Set(model.ghost.flatMap((k) => nodesOf(this.nodes.keys(), k))) : null
    this.scene.traverse((c) => {
      if (!(c instanceof THREE.Mesh) || !c.userData.node) return
      const key = c.userData.node as string
      const m = c.material as THREE.MeshPhysicalMaterial, f = FINISHES[m.name] ?? FINISHES.steel
      const on = !!this.lit?.has(key)
      const base = f.alpha ?? 1
      const glass = Math.max(this.fade * (on || !this.lit ? 0 : 1), covers?.has(key) ? this.ghost : 0)
      const gone = this.gone.get(key) ?? 0
      c.visible = gone < 0.99
      m.opacity = base * (1 - glass * 0.87) * (1 - gone)
      m.depthWrite = m.opacity > 0.6
      m.aoMapIntensity = 1 - 0.55 * o
      const tint = on ? this.fade : 0, pose = poses[key]
      m.color.set(f.color)
      if (tint) { m.color.lerp(BLUE, tint * 0.72); m.emissive.copy(BLUE); m.emissiveIntensity = tint * 0.32 }
      else if (f.glow) { m.emissive.set(f.color); m.emissiveIntensity = f.glow * 0.5 * (1 - glass) * (pose?.lit ? pose.g : 1) }
      else if (pose?.g) { m.color.lerp(AMBER, pose.g * 0.35); m.emissive.copy(AMBER); m.emissiveIntensity = pose.g * 0.55 }
      else m.emissiveIntensity = 0
      c.castShadow = !f.alpha && glass < 0.5 && gone < 0.5
      c.renderOrder = m.opacity < 0.999 ? 2 : 0
    })
    this.scene.updateMatrixWorld()
    if (this.shadow) {
      const moved = this.shadowDirty || !!this.clip || (this.fade > 0 && this.fade < 1)
      if (moved) this.renderer.shadowMap.needsUpdate = true
      // A tall model stands on the same patch of floor whatever moves inside it.
      if (this.shadowDirty || (this.clip && !this.big)) this.shadow.draw(this.renderer, this.scene)
      this.shadowDirty = false
      ;(this.shadow.plane.material as THREE.MeshBasicMaterial).opacity = 0.62 * (1 - 0.35 * o)
    }
    this.renderer.render(this.scene, this.camera)
    if (this.on.spots) this.sendSpots(now)
  }

  private ray = new THREE.Raycaster()

  private sendSpots(now: number) {
    const el = this.renderer.domElement, w = el.clientWidth, h = el.clientHeight
    const v = new THREE.Vector3(), eye = this.camera.position
    const check = !this.lit && (this.still || now - this.checkAt > 100)
    if (check) this.checkAt = now
    const out: Spot[] = []
    // What can hide a number, each with the eye seen from its own space.
    const solid = check
      ? this.meshes.flatMap((m) => {
          const look = m.material as THREE.Material
          if (!m.visible || look.opacity <= 0.5) return []
          const inside = m.matrixWorld.clone().invert()
          return [{ node: m.userData.node as string, tree: this.trees.get(m.geometry)!, front: look.side === THREE.FrontSide, inside, eye: eye.clone().applyMatrix4(inside) }]
        })
      : []
    for (const [key, node] of this.nodes) {
      if (this.pins && !this.pins.has(key)) continue
      const world = node.localToWorld(v3(this.model.parts[key].anchor))
      // Hidden behind something else? A little slack keeps a number from flickering on its own surface.
      if (check) this.hidden.set(key, solid.some((s) => s.node !== key && s.tree.blocks(s.eye, v.copy(world).applyMatrix4(s.inside).sub(s.eye).multiplyScalar(0.985), s.front)) ? 0 : 1)
      v.copy(world).project(this.camera)
      const inside = v.z < 1 && Math.abs(v.x) < 1.02 && Math.abs(v.y) < 1.02
      out.push({ key, x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h, shown: inside ? (this.lit ? 1 : (this.hidden.get(key) ?? 1)) : 0 })
    }
    this.on.spots!(out)
  }

  private resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight
    if (!w || !h) return
    const now = this.renderer.getSize(new THREE.Vector2())
    if (now.x !== w || now.y !== h) this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    // A frame narrower than the shot was fitted to steps back, so nothing is cut.
    this.setFit(this.fit)
    this.touch()
  }

  /* ---- pointer */
  private start: { x: number; y: number } | null = null
  private down = (e: PointerEvent) => { this.start = { x: e.clientX, y: e.clientY } }
  private up = (e: PointerEvent) => {
    const s = this.start
    this.start = null
    if (!s || Math.hypot(e.clientX - s.x, e.clientY - s.y) > 6 || !this.on.pick) return
    const r = this.renderer.domElement.getBoundingClientRect()
    this.ray.far = Infinity
    this.ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.camera)
    const hits = this.ray.intersectObjects([...this.nodes.values()], true).filter((i) => i.object.visible)
    const solid = hits.find((i) => (((i.object as THREE.Mesh).material as THREE.MeshPhysicalMaterial).opacity ?? 1) > 0.5) ?? hits[0]
    this.on.pick((solid?.object.userData.node as string | undefined) ?? null)
  }

  private lost = (e: Event) => {
    e.preventDefault()
    this.on.lost?.()
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.raf)
    this.observer.disconnect()
    this.controls.dispose()
    const el = this.renderer.domElement
    el.removeEventListener('webglcontextlost', this.lost)
    el.removeEventListener('pointerdown', this.down)
    el.removeEventListener('pointerup', this.up)
    this.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      o.geometry.dispose()
      const m = o.material as THREE.MeshPhysicalMaterial
      m.normalMap?.dispose()
      m.aoMap?.dispose()
      m.dispose?.()
    })
    this.scene.environment?.dispose()
    this.shadow?.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    el.remove()
  }
}
