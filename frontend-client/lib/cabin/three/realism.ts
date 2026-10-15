"use client";

/**
 * The realism pass dressed over each cabin build (live studio, photo mode and
 * thumbnails alike):
 *
 *  - contact shading: soft dark gradients where walls meet the floor and the
 *    ceiling and down every corner — a baked ambient-occlusion look for the
 *    price of a few transparent quads;
 *  - ceiling light wash: the upper walls brighten towards the light, as they
 *    do in a real car;
 *  - a real mirror: three's Reflector over the mirror panel, tinted like
 *    silvered glass with a bevelled edge, sized to the screen and only drawn
 *    while it faces the camera;
 *  - closed landing doors in the openings (walk-in mode and interior photos);
 *  - soft shadows, only for the high-quality photo path.
 *
 * Everything added is tagged `userData.noExport` so GLB/USDZ exports carry the
 * cabin's own geometry only, and all of it is disposed here.
 */
import * as THREE from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import { WALLS, wallLengthMm, type WallId } from "@/lib/cabin/geometry";
import { proceduralCanvas } from "@/lib/cabin/materials-gen/browser";
import { nearCorner, openingsOnWall, subtractSpans, type Opening } from "./spans";
import { reflectorTextureSize } from "./render-math";
import type { BuiltDesign, StudioApi } from "./studio-bridge";
import { liteRendering } from "./quality";
import { decorateProcedural, setSurfaceRelief } from "./surface-textures";

/** Wall thickness in Cabin3DView (the interior face is the frame's z = 0). */
const WALL_T = 0.04;
/** Overlays sit just proud of the wall's interior face (and the skirting). */
const WALL_OFF = -0.0135;
const FLOOR_Y = 0.0105;

export interface RealismTarget {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  cabin: THREE.Group;
  parts: Map<string, { group: THREE.Group }>;
  interiorLight: THREE.PointLight;
  requestRender: () => void;
  /** Colour behind the car, used where the mirror sees past the walls. */
  background: string;
}

export interface Realism {
  afterBuild(design: BuiltDesign): void;
  beforeRender(opts?: { exploded?: boolean }): void;
  /** Closed landing doors in every opening (and a HOME car's own leaves shut). */
  setDoorsClosed(closed: boolean): void;
  isDoorsClosed(): boolean;
  /** Soft shadows from the ceiling light: photo path only. */
  setShadows(on: boolean): void;
  /** Reflection texture scale for a render of `width × height` device pixels. */
  setReflectorResolution(width: number, height: number): void;
  dispose(): void;
}

function gradientTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 4;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    // An alpha map is read from the green channel of an opaque image.
    // Row 0 (v = 1) clear → bottom (v = 0) full, eased so the falloff reads soft.
    for (let y = 0; y < 128; y++) {
      const g = Math.round(Math.pow(y / 127, 2.2) * 255);
      ctx.fillStyle = `rgb(${g},${g},${g})`;
      ctx.fillRect(0, y, 4, 1);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}

/**
 * A quad from its dark/bright edge (a → b) to its fading edge (c → d), with
 * the gradient position at each edge (0 = full strength, 1 = clear).
 */
function quad(
  a: THREE.Vector3Like,
  b: THREE.Vector3Like,
  c: THREE.Vector3Like,
  d: THREE.Vector3Like,
  vNear = 0,
  vFar = 1,
): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, d.x, d.y, d.z], 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, vNear, 1, vNear, 1, vFar, 0, vFar], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Silvered glass: the reflection, tinted, with a polished bevel catching light along the edge. */
const MIRROR_SHADER = {
  name: "MontraMirror",
  uniforms: {
    color: { value: new THREE.Color(0.86, 0.9, 0.9) },
    tDiffuse: { value: null as THREE.Texture | null },
    textureMatrix: { value: null as THREE.Matrix4 | null },
    size: { value: new THREE.Vector2(1, 1) },
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vUv;
    varying vec2 vLocal;
    #include <common>
    #include <logdepthbuf_pars_vertex>
    void main() {
      vUv = textureMatrix * vec4( position, 1.0 );
      vLocal = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
      #include <logdepthbuf_vertex>
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    uniform vec2 size;
    varying vec4 vUv;
    varying vec2 vLocal;
    #include <logdepthbuf_pars_fragment>
    void main() {
      #include <logdepthbuf_fragment>
      vec3 base = texture2DProj( tDiffuse, vUv ).rgb * color;
      // Distance to the nearest edge, in metres.
      vec2 m = vLocal * size;
      float e = min( min( m.x, size.x - m.x ), min( m.y, size.y - m.y ) );
      // A 12 mm bevel: a bright polished line, then the bevel's darker slope.
      float line = 1.0 - smoothstep( 0.0, 0.0025, abs( e - 0.0035 ) );
      float slope = 1.0 - smoothstep( 0.004, 0.012, e );
      vec3 c = mix( base, base * 0.7 + vec3( 0.025 ), slope * 0.8 );
      c += vec3( 0.18 ) * line;
      gl_FragColor = vec4( c, 1.0 );
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

function supportsReflector(renderer: THREE.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    if (typeof WebGL2RenderingContext === "undefined" || !(gl instanceof WebGL2RenderingContext)) return false;
    return renderer.extensions.has("EXT_color_buffer_float") || renderer.extensions.has("EXT_color_buffer_half_float");
  } catch {
    return false;
  }
}

const coarsePointer = () =>
  typeof window !== "undefined" && (window.matchMedia?.("(pointer: coarse)").matches || (window.devicePixelRatio || 1) >= 2.5);

export function createRealism(target: RealismTarget, opts: { mirror?: boolean } = {}): Realism {
  const { renderer, scene, cabin, parts } = target;
  // A CPU rasteriser keeps the plain studio: no relief maps, no mirror pass.
  const lite = liteRendering(renderer.getContext());
  setSurfaceRelief(!lite);
  const gradient = gradientTexture();
  const shade = (opacity: number) =>
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      alphaMap: gradient,
      transparent: true,
      opacity,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
      toneMapped: false,
    });
  const floorAo = shade(0.42);
  const ceilingAo = shade(0.26);
  const cornerAo = shade(0.3);
  const wash = new THREE.MeshBasicMaterial({
    color: 0xfff2dc,
    alphaMap: gradient,
    transparent: true,
    opacity: 0.12,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const bevel = new THREE.MeshStandardMaterial({ color: "#e9eef1", metalness: 1, roughness: 0.12, envMapIntensity: 1.3 });
  // Landing doors: vertical hairline stainless, as on nearly every landing.
  const landingSteel = new THREE.MeshStandardMaterial({ color: "#eef1f3", metalness: 0.55, roughness: 0.38, envMapIntensity: 1.2 });
  const seam = new THREE.MeshStandardMaterial({ color: "#2a2e33", metalness: 0.4, roughness: 0.6 });
  let landingTexture: THREE.CanvasTexture | null = null;
  try {
    const spec = { family: "BRUSHED_METAL" as const, params: { direction: "v", strength: 0.55 }, seed: 11 };
    const { canvas, generated } = proceduralCanvas(spec, 256);
    landingTexture = new THREE.CanvasTexture(canvas);
    landingTexture.colorSpace = THREE.SRGBColorSpace;
    landingTexture.wrapS = landingTexture.wrapT = THREE.RepeatWrapping;
    landingSteel.map = landingTexture;
    decorateProcedural(landingSteel, spec, generated, 0.38, target.requestRender);
  } catch {
    /* A canvas-less environment keeps the plain steel. */
  }
  const mirrorEnabled = opts.mirror !== false && !lite && supportsReflector(renderer);
  const background = new THREE.Color(target.background);

  /** Per-wall overlay groups (shown/hidden with that wall's x-ray state). */
  let overlays: Array<{ wall: WallId; group: THREE.Group }> = [];
  let closedDoors: THREE.Group[] = [];
  let mirror: { reflector: Reflector; panel: THREE.Mesh; extras: THREE.Mesh[] } | null = null;
  let doorsClosed = false;
  let washBase = 0.12;
  let reflectorSize = { width: 512, height: 512 };
  let spot: THREE.SpotLight | null = null;
  let savedInterior = 0;
  const ownGeometries = new Set<THREE.BufferGeometry>();

  const track = <T extends THREE.Object3D>(obj: T): T => {
    obj.userData.noExport = true;
    obj.traverse((o) => {
      o.userData.noExport = true;
      if (o instanceof THREE.Mesh) ownGeometries.add(o.geometry);
    });
    return obj;
  };

  const disposeMirror = () => {
    if (!mirror) return;
    mirror.reflector.removeFromParent();
    mirror.reflector.dispose();
    mirror.extras.forEach((m) => m.removeFromParent());
    mirror = null;
  };

  const clearOwn = () => {
    // buildCabin already removed (and disposed) whatever hung in the part
    // groups; free anything of ours it did not reach.
    for (const { group } of overlays) group.removeFromParent();
    for (const group of closedDoors) group.removeFromParent();
    disposeMirror();
    ownGeometries.forEach((g) => g.dispose());
    ownGeometries.clear();
    overlays = [];
    closedDoors = [];
  };

  const applyDoorsClosed = () => {
    for (const group of closedDoors) group.visible = doorsClosed;
    cabin.traverse((obj) => {
      if (obj.userData.leaf) obj.visible = !doorsClosed;
    });
  };

  const buildOverlays = (design: BuiltDesign) => {
    const { dimensions, doors } = design;
    const h = dimensions.heightMm / 1000;
    const lit = target.interiorLight.intensity > 2.5;
    washBase = lit ? 0.16 : 0.11;
    wash.opacity = washBase;
    const washBottom = h * 0.42;
    for (const wall of WALLS) {
      const part = parts.get(wall);
      const holder = part?.group.userData.frame as THREE.Group | undefined;
      if (!holder) continue;
      const length = wallLengthMm(wall, dimensions) / 1000;
      const openings = openingsOnWall(wall, doors, dimensions);
      const group = new THREE.Group();
      group.name = `realism:${wall}`;
      const add = (geometry: THREE.BufferGeometry, material: THREE.Material, order = 1) => {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.renderOrder = order;
        group.add(mesh);
      };
      const z = WALL_OFF;
      // Wall foot and the floor beside it, broken at the doorways.
      for (const s of subtractSpans(0, length, openings, 0.005)) {
        add(quad(v3(s.from, 0.012, z), v3(s.to, 0.012, z), v3(s.to, 0.24, z), v3(s.from, 0.24, z)), floorAo);
        add(quad(v3(s.from, FLOOR_Y, z), v3(s.to, FLOOR_Y, z), v3(s.to, FLOOR_Y, -0.24), v3(s.from, FLOOR_Y, -0.24)), floorAo);
      }
      // Wall head and the ceiling beside it (the wall runs above every door).
      add(quad(v3(0, h, z), v3(length, h, z), v3(length, h - 0.13, z), v3(0, h - 0.13, z)), ceilingAo, 2);
      add(quad(v3(0, h - 0.0125, z), v3(length, h - 0.0125, z), v3(length, h - 0.0125, -0.16), v3(0, h - 0.0125, -0.16)), ceilingAo);
      // Light wash: bright under the ceiling, fading by mid-wall; over a doorway it stops at the head.
      for (const s of subtractSpans(0, length, openings, 0)) {
        add(quad(v3(s.from, h - 0.01, z), v3(s.to, h - 0.01, z), v3(s.to, washBottom, z), v3(s.from, washBottom, z)), wash, 0);
      }
      for (const o of openings) {
        const bottom = Math.max(o.height + 0.04, washBottom);
        if (bottom >= h - 0.02) continue;
        const vFar = (h - 0.01 - bottom) / (h - 0.01 - washBottom);
        add(quad(v3(o.from, h - 0.01, z), v3(o.to, h - 0.01, z), v3(o.to, bottom, z), v3(o.from, bottom, z), 0, vFar), wash, 0);
      }
      // Corners, unless a doorway runs into them.
      const reach = 0.17;
      if (!nearCorner(openings, length, "start", reach + 0.02))
        add(quad(v3(0, 0, z), v3(0, h, z), v3(reach, h, z), v3(reach, 0, z)), cornerAo);
      if (!nearCorner(openings, length, "end", reach + 0.02))
        add(quad(v3(length, 0, z), v3(length, h, z), v3(length - reach, h, z), v3(length - reach, 0, z)), cornerAo);
      holder.add(track(group));
      overlays.push({ wall, group });

      if (openings.length) closedDoors.push(...buildClosedDoors(holder, openings));
    }
  };

  const buildClosedDoors = (holder: THREE.Group, openings: Opening[]) =>
    openings.map((o) => {
      const group = new THREE.Group();
      const width = o.to - o.from;
      const opening = o.door.opening ?? "CENTER";
      // The landing door sits just outside the car's wall, as on a real landing.
      const z = WALL_T + 0.022;
      const panel = new THREE.Mesh(new THREE.BoxGeometry(width + 0.03, o.height + 0.02, 0.02), landingSteel);
      panel.position.set(o.from + width / 2, (o.height + 0.02) / 2, z);
      group.add(panel);
      // Where the leaves meet: centre for centre-opening, a third in for side-opening stacks.
      const seams =
        opening === "CENTER" ? [0.5] : opening === "SIDE_3" ? [1 / 3, 2 / 3] : opening === "SWING" || opening === "VERTICAL_BIPARTING" ? [] : [0.5];
      for (const f of seams) {
        const s = new THREE.Mesh(new THREE.BoxGeometry(0.004, o.height, 0.004), seam);
        s.position.set(o.from + width * f, o.height / 2, z - 0.011);
        group.add(s);
      }
      if (opening === "VERTICAL_BIPARTING") {
        const s = new THREE.Mesh(new THREE.BoxGeometry(width, 0.004, 0.004), seam);
        s.position.set(o.from + width / 2, o.height / 2, z - 0.011);
        group.add(s);
      }
      group.visible = doorsClosed;
      holder.add(track(group));
      return group;
    });

  const buildMirror = () => {
    if (!mirrorEnabled) return;
    let panel: THREE.Mesh | null = null;
    cabin.traverse((obj) => {
      if (!panel && obj instanceof THREE.Mesh && obj.userData.mirror) panel = obj;
    });
    const found = panel as THREE.Mesh | null;
    if (!found || !found.parent) return;
    const params = (found.geometry as THREE.BoxGeometry).parameters;
    if (!params) return;
    const width = params.width;
    const height = params.height;
    const front = found.position.z - params.depth / 2;
    const reflector = new Reflector(new THREE.PlaneGeometry(width, height), {
      textureWidth: reflectorSize.width,
      textureHeight: reflectorSize.height,
      clipBias: 0.003,
      multisample: coarsePointer() ? 0 : 4,
      shader: MIRROR_SHADER,
    });
    (reflector.material as THREE.ShaderMaterial).uniforms.size.value.set(width, height);
    reflector.position.set(found.position.x, found.position.y, front - 0.0006);
    reflector.rotation.y = Math.PI; // face into the car (-z)
    // The reflection sees past the walls only from outside: give it the studio backdrop, not black.
    const draw = reflector.onBeforeRender;
    reflector.onBeforeRender = function (r, s, c, g, m, grp) {
      const previous = s.background;
      s.background = background;
      try {
        draw.call(this, r, s, c, g, m, grp);
      } finally {
        s.background = previous;
      }
    };
    found.parent.add(reflector);
    track(reflector);
    // A thin polished frame stands proud of the glass on every side.
    const extras: THREE.Mesh[] = [];
    const t = 0.008;
    const edges: Array<[number, number, number, number]> = [
      [width + t * 2, t, 0, height / 2 + t / 2],
      [width + t * 2, t, 0, -height / 2 - t / 2],
      [t, height, -width / 2 - t / 2, 0],
      [t, height, width / 2 + t / 2, 0],
    ];
    for (const [sx, sy, dx, dy] of edges) {
      const edge = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, 0.01), bevel);
      edge.position.set(found.position.x + dx, found.position.y + dy, front + 0.001);
      found.parent.add(edge);
      track(edge);
      extras.push(edge);
    }
    mirror = { reflector, panel: found, extras };
  };

  return {
    afterBuild(design) {
      clearOwn();
      buildOverlays(design);
      buildMirror();
      applyDoorsClosed();
      if (spot) {
        // A rebuild mid-photo (rare): keep the new meshes in the shadow pass.
        this.setShadows(false);
        this.setShadows(true);
      }
    },

    beforeRender(opts) {
      const exploded = !!opts?.exploded;
      for (const { wall, group } of overlays) {
        let faded = false;
        parts.get(wall)?.group.traverse((obj) => {
          if (!faded && obj instanceof THREE.Mesh && obj.userData.wall && obj.userData.solid && obj.material !== obj.userData.solid)
            faded = true;
        });
        group.visible = !exploded && !faded;
      }
      if (mirror) {
        const solid = mirror.panel.material === mirror.panel.userData.solid;
        mirror.reflector.visible = solid;
        mirror.extras.forEach((e) => (e.visible = solid));
      }
    },

    setDoorsClosed(closed) {
      doorsClosed = closed;
      applyDoorsClosed();
      target.requestRender();
    },

    isDoorsClosed() {
      return doorsClosed;
    },

    setShadows(on) {
      if (on && !spot) {
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.VSMShadowMap;
        const box = new THREE.Box3().setFromObject(cabin);
        const top = Number.isFinite(box.max.y) ? box.max.y : 2.3;
        savedInterior = target.interiorLight.intensity;
        spot = new THREE.SpotLight(target.interiorLight.color, savedInterior * 1.15, Math.max(4, top * 2), 1.25, 0.9, 1.4);
        spot.position.set(0, top - 0.12, 0);
        spot.target.position.set(0, 0, 0);
        spot.castShadow = true;
        spot.shadow.mapSize.set(2048, 2048);
        spot.shadow.bias = -0.0004;
        spot.shadow.normalBias = 0.015;
        spot.shadow.radius = 8;
        spot.shadow.blurSamples = 16;
        spot.userData.noExport = true;
        scene.add(spot, spot.target);
        target.interiorLight.intensity = savedInterior * 0.35;
        cabin.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh) || obj.userData.noExport) return;
          const m = obj.material as THREE.MeshStandardMaterial;
          const emissive = !!m.emissive && m.emissive.getHex() !== 0 && (m.emissiveIntensity ?? 0) > 0.5;
          const ceiling = obj.userData.surface === "CEILING";
          obj.castShadow = !emissive && !ceiling;
          obj.receiveShadow = true;
        });
      } else if (!on && spot) {
        scene.remove(spot, spot.target);
        spot.dispose();
        spot = null;
        target.interiorLight.intensity = savedInterior;
        renderer.shadowMap.enabled = false;
        cabin.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.castShadow = false;
            obj.receiveShadow = false;
          }
        });
      }
      // Lights and shadow receivers changed: every program recompiles on its next draw.
      cabin.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          const list = Array.isArray(obj.material) ? obj.material : [obj.material];
          list.forEach((m) => (m.needsUpdate = true));
        }
      });
    },

    setReflectorResolution(width, height) {
      reflectorSize = reflectorTextureSize(width, height, coarsePointer());
      if (mirror) {
        const rt = mirror.reflector.getRenderTarget();
        if (rt.width !== reflectorSize.width || rt.height !== reflectorSize.height) rt.setSize(reflectorSize.width, reflectorSize.height);
      }
    },

    dispose() {
      if (spot) this.setShadows(false);
      clearOwn();
      [floorAo, ceilingAo, cornerAo, wash, bevel, landingSteel, seam].forEach((m) => m.dispose());
      gradient.dispose();
      landingTexture?.dispose();
    },
  };
}

/** Wires the realism pass into the live studio's build and frame hooks. */
export function installRealism(api: StudioApi): Realism {
  const realism = createRealism({
    renderer: api.renderer,
    scene: api.scene,
    cabin: api.cabin,
    parts: api.parts,
    interiorLight: api.interiorLight,
    requestRender: api.requestRender,
    background: api.background,
  });
  const size = new THREE.Vector2();
  const onBuild = (design: BuiltDesign) => realism.afterBuild(design);
  const onFrame = () => {
    api.renderer.getDrawingBufferSize(size);
    realism.setReflectorResolution(size.x, size.y);
    realism.beforeRender({ exploded: api.view().exploded });
  };
  api.ext.afterBuild.add(onBuild);
  api.ext.beforeRender.add(onFrame);
  const dispose = realism.dispose.bind(realism);
  realism.dispose = () => {
    api.ext.afterBuild.delete(onBuild);
    api.ext.beforeRender.delete(onFrame);
    dispose();
  };
  return realism;
}
