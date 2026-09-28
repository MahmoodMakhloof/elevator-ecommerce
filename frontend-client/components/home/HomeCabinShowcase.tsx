"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { Box } from "lucide-react";
import { useI18n } from "@/lib/i18n";
// Presets live in a three-free module so the section can render its chips
// without pulling three.js into the initial home bundle.
import { CABIN_PRESETS, type CabinPreset } from "./cabinPresets";

export { CABIN_PRESETS, type CabinPreset };

/**
 * Home-page cabin showcase: one fixed, hand-modelled cabin whose finishes are
 * swapped by preset — each preset one of the studio's reference designs,
 * wearing the studio's own texture maps (see `cabinPresets.ts`). Unlike the studio (`components/cabin/Cabin3DView.tsx`)
 * nothing here reads the design store or the catalog — it is a marketing
 * visual, loaded lazily (see `sections/CabinShowcaseSection.tsx`) so three.js
 * never ships in the initial home bundle.
 *
 * Model space: metres, floor top at y = 0, cabin centred on x/z, the open
 * front faces +z. The camera orbits the front half only, so the interior is
 * always on show; auto-rotate sweeps back and forth between the limits.
 *
 * Render on demand: frames are drawn only while the camera moves (drag,
 * damping, auto-rotate), during a preset tween, or after a resize — and never
 * while the canvas is scrolled out of view.
 */

/* ------------------------------------------------------------- dimensions */
const W = 1.6; // width (x)
const D = 1.4; // depth (z)
const H = 2.3; // interior height (y)
const SHELL_T = 0.03;
const PANEL_T = 0.012;
const GAP = 0.004; // panel reveal
const CEILING_T = 0.07;
const FLOOR_T = 0.06;
const RAIL_Y = 0.92;
const RAIL_R = 0.016;
const RAIL_OFFSET = 0.06; // rail centre to panel face
const TWEEN_MS = 300;
const AZIMUTH_LIMIT = THREE.MathUtils.degToRad(40);

/** Materials a preset drives; mutated in place, never rebuilt. */
interface PresetMaterials {
  wall: THREE.MeshStandardMaterial;
  floor: THREE.MeshStandardMaterial;
  trim: THREE.MeshStandardMaterial;
  downlight: THREE.MeshStandardMaterial;
  button: THREE.MeshStandardMaterial;
  interior: THREE.PointLight;
}

interface PresetState {
  wallColor: THREE.Color;
  wallMetalness: number;
  wallRoughness: number;
  floorColor: THREE.Color;
  floorRoughness: number;
  light: THREE.Color;
  trim: THREE.Color;
}

const presetState = (p: CabinPreset): PresetState => ({
  wallColor: new THREE.Color(p.wall.color),
  wallMetalness: p.wall.metalness,
  wallRoughness: p.wall.roughness,
  floorColor: new THREE.Color(p.floor.color),
  floorRoughness: p.floor.roughness,
  light: new THREE.Color(p.ceilingLight),
  trim: new THREE.Color(p.trim),
});

const readState = (m: PresetMaterials): PresetState => ({
  wallColor: m.wall.color.clone(),
  wallMetalness: m.wall.metalness,
  wallRoughness: m.wall.roughness,
  floorColor: m.floor.color.clone(),
  floorRoughness: m.floor.roughness,
  light: m.downlight.emissive.clone(),
  trim: m.trim.color.clone(),
});

function writeState(m: PresetMaterials, a: PresetState, b: PresetState, t: number) {
  const lerp = THREE.MathUtils.lerp;
  m.wall.color.lerpColors(a.wallColor, b.wallColor, t);
  m.wall.metalness = lerp(a.wallMetalness, b.wallMetalness, t);
  m.wall.roughness = lerp(a.wallRoughness, b.wallRoughness, t);
  m.floor.color.lerpColors(a.floorColor, b.floorColor, t);
  m.floor.roughness = lerp(a.floorRoughness, b.floorRoughness, t);
  m.downlight.emissive.lerpColors(a.light, b.light, t);
  m.button.emissive.lerpColors(a.light, b.light, t);
  m.interior.color.lerpColors(a.light, b.light, t);
  m.trim.color.lerpColors(a.trim, b.trim, t);
}

/** One texture tile spans this many metres, as in the studio (`Cabin3DView`'s TEXTURE_TILE_M). */
const TEXTURE_TILE_M = 2.4;

function box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  return mesh;
}

export default function HomeCabinShowcase({
  preset,
  autoRotate,
}: {
  preset: CabinPreset;
  autoRotate: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  // Bridges from the long-lived scene to later prop changes.
  const api = useRef<{ applyPreset: (p: CabinPreset) => void; setAutoRotate: (on: boolean) => void } | null>(null);
  const initial = useRef({ preset, autoRotate });

  useEffect(() => {
    const container = host.current;
    if (!container) return;
    // RTL readers get the mirrored composition: panel on -x, camera at +azimuth.
    const rtl = container.closest("[dir]")?.getAttribute("dir") === "rtl";
    const copSide = rtl ? -1 : 1;
    let renderer: THREE.WebGLRenderer;
    const dpr = window.devicePixelRatio || 1;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: dpr < 2, alpha: true, powerPreference: "high-performance" });
    } catch {
      // WebGL capability can only be probed against the mounted DOM.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setFailed(true);
      return;
    }
    renderer.setPixelRatio(Math.min(dpr, 1.75));
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.95;
    const canvas = renderer.domElement;
    canvas.style.display = "block";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.cursor = "grab";
    canvas.setAttribute("aria-hidden", "true");
    container.appendChild(canvas);

    /* ------------------------------------------------ environment + light */
    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const environment = pmrem.fromScene(room, 0.04);
    scene.environment = environment.texture;
    room.dispose();
    pmrem.dispose();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x70767c, 0.7));
    const sun = new THREE.DirectionalLight(0xffffff, 1.1);
    sun.position.set(2.5, 5, 4);
    scene.add(sun);
    // Below the ceiling plane so the downlights don't paint a hotspot on it.
    const interior = new THREE.PointLight(0xffffff, 1.8, 4.5, 1.6);
    interior.position.set(0, H * 0.62, 0);
    scene.add(interior);

    /* ------------------------------------------------------- materials */
    const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const mats: PresetMaterials = {
      wall: new THREE.MeshStandardMaterial({ envMapIntensity: 0.85 }),
      floor: new THREE.MeshStandardMaterial({ metalness: 0 }),
      trim: new THREE.MeshStandardMaterial({ metalness: 0.6, roughness: 0.45 }),
      downlight: new THREE.MeshStandardMaterial({ color: 0x000000, emissiveIntensity: 2.4 }),
      button: new THREE.MeshStandardMaterial({ color: 0x000000, emissiveIntensity: 1.3 }),
      interior,
    };
    const steel = new THREE.MeshStandardMaterial({ color: 0xd9dce0, metalness: 1, roughness: 0.26 });
    // The mirror reflects the cabin itself: a cube capture from the cabin's
    // centre, refreshed whenever a preset finishes, not the studio room.
    const mirrorTarget = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
    const cubeCamera = new THREE.CubeCamera(0.05, 10, mirrorTarget);
    cubeCamera.position.set(0, 1.35, 0.35);
    scene.add(cubeCamera);
    const mirror = new THREE.MeshStandardMaterial({
      color: 0xaeb4bb,
      metalness: 1,
      roughness: 0.08,
      envMap: mirrorTarget.texture,
      // The capture dims the studio room itself (see captureMirror), so the
      // reflection reads at full strength like real mirror glass.
      envMapIntensity: 1,
    });
    // Outer skin: galvanised sheet, fixed across presets.
    const skin = new THREE.MeshStandardMaterial({ color: 0x9aa1a8, metalness: 0.55, roughness: 0.5 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x0b0d10, metalness: 0.3, roughness: 0.12 });
    const ownMaterials: THREE.Material[] = [
      mats.wall,
      mats.floor,
      mats.trim,
      mats.downlight,
      mats.button,
      steel,
      mirror,
      skin,
      glass,
    ];

    /* ----------------------------------------------------------- cabin */
    const cabin = new THREE.Group();
    scene.add(cabin);
    const innerW = W - 2 * SHELL_T;
    const innerD = D - SHELL_T;
    const panelH = H - CEILING_T - GAP;
    const backFace = -D / 2 + SHELL_T; // interior face of the back shell
    const sideFace = innerW / 2; // interior face of each side shell

    // Floor slab + front sill.
    cabin.add(box(W, FLOOR_T, D, mats.floor, 0, -FLOOR_T / 2, 0));
    cabin.add(box(W, 0.008, 0.07, steel, 0, 0.004, D / 2 - 0.035));
    // Shell: a galvanised outer skin, lined inside with the trim finish that
    // shows through the panel reveals. The ceiling is trim underneath.
    const LINING = 0.003;
    cabin.add(box(W, H, SHELL_T - LINING, skin, 0, H / 2, -D / 2 + (SHELL_T - LINING) / 2));
    cabin.add(box(W - 2 * SHELL_T, H, LINING, mats.trim, 0, H / 2, -D / 2 + SHELL_T - LINING / 2));
    for (const side of [-1, 1]) {
      cabin.add(box(SHELL_T - LINING, H, D, skin, side * (W / 2 - (SHELL_T - LINING) / 2), H / 2, 0));
      cabin.add(box(LINING, H, D - SHELL_T, mats.trim, side * (W / 2 - SHELL_T + LINING / 2), H / 2, SHELL_T / 2));
    }
    cabin.add(box(W, CEILING_T - 0.01, D, mats.trim, 0, H - CEILING_T / 2 - 0.005, 0));
    cabin.add(box(W + 0.002, 0.01, D + 0.002, skin, 0, H - 0.003, 0)); // proud of the walls: no coplanar tops

    /** Three vertical panels along a wall of `length`, with reveals between. */
    const panelWidth = (length: number) => (length - 2 * GAP) / 3;
    const panelY = GAP + panelH / 2 - GAP / 2;
    const bw = panelWidth(innerW);
    for (let i = 0; i < 3; i++) {
      const x = -innerW / 2 + bw / 2 + i * (bw + GAP);
      cabin.add(box(bw, panelH - GAP, PANEL_T, mats.wall, x, panelY, backFace + PANEL_T / 2));
    }
    const sw = panelWidth(innerD);
    for (const side of [-1, 1])
      for (let i = 0; i < 3; i++) {
        const z = backFace + sw / 2 + i * (sw + GAP);
        cabin.add(box(PANEL_T, panelH - GAP, sw, mats.wall, side * (sideFace - PANEL_T / 2), panelY, z));
      }

    // Mirror: the upper half of the back wall, above the handrail.
    const mirrorBottom = 1.12;
    const mirrorTop = H - CEILING_T - 0.14;
    const mirrorPanel = box(
      innerW - 0.2,
      mirrorTop - mirrorBottom,
      0.006,
      mirror,
      0,
      (mirrorTop + mirrorBottom) / 2,
      backFace + PANEL_T + 0.004,
    );
    cabin.add(mirrorPanel);
    // A thin steel frame around the mirror.
    const frameT = 0.012;
    const mw = innerW - 0.2;
    const mh = mirrorTop - mirrorBottom;
    const fz = backFace + PANEL_T + 0.005;
    cabin.add(box(mw + frameT * 2, frameT, 0.01, steel, 0, mirrorTop + frameT / 2, fz));
    cabin.add(box(mw + frameT * 2, frameT, 0.01, steel, 0, mirrorBottom - frameT / 2, fz));
    for (const side of [-1, 1])
      cabin.add(box(frameT, mh, 0.01, steel, side * (mw / 2 + frameT / 2), (mirrorTop + mirrorBottom) / 2, fz));

    // Ceiling: four emissive downlights with a steel bezel.
    const discGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.006, 40);
    const bezelGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.004, 40);
    const ceilingY = H - CEILING_T;
    for (const x of [-0.38, 0.38])
      for (const z of [-0.3, 0.3]) {
        const bezel = new THREE.Mesh(bezelGeo, steel);
        bezel.position.set(x, ceilingY - 0.002, z);
        const disc = new THREE.Mesh(discGeo, mats.downlight);
        disc.position.set(x, ceilingY - 0.004, z);
        cabin.add(bezel, disc);
      }

    // Handrail: a brushed-steel bar on the back and both sides, on brackets.
    const railFace = RAIL_OFFSET;
    const railGeo = (length: number) => new THREE.CylinderGeometry(RAIL_R, RAIL_R, length, 24);
    const capGeo = new THREE.SphereGeometry(RAIL_R, 20, 12);
    const bracketGeo = new THREE.CylinderGeometry(0.008, 0.008, railFace, 12);
    const backRailLen = innerW - 0.36;
    const backRail = new THREE.Mesh(railGeo(backRailLen), steel);
    backRail.rotation.z = Math.PI / 2;
    const backRailZ = backFace + PANEL_T + railFace;
    backRail.position.set(0, RAIL_Y, backRailZ);
    cabin.add(backRail);
    for (const x of [-backRailLen / 2, backRailLen / 2]) {
      const cap = new THREE.Mesh(capGeo, steel);
      cap.position.set(x, RAIL_Y, backRailZ);
      const bracket = new THREE.Mesh(bracketGeo, steel);
      bracket.rotation.x = Math.PI / 2;
      bracket.position.set(x * 0.86, RAIL_Y, backFace + PANEL_T + railFace / 2);
      cabin.add(cap, bracket);
    }
    const sideRailLen = innerD - 0.5;
    const sideRailZ = backFace + 0.2 + sideRailLen / 2;
    for (const side of [-1, 1]) {
      const x = side * (sideFace - PANEL_T - railFace);
      const rail = new THREE.Mesh(railGeo(sideRailLen), steel);
      rail.rotation.x = Math.PI / 2;
      rail.position.set(x, RAIL_Y, sideRailZ);
      cabin.add(rail);
      for (const end of [-1, 1]) {
        const z = sideRailZ + (end * sideRailLen) / 2;
        const cap = new THREE.Mesh(capGeo, steel);
        cap.position.set(x, RAIL_Y, z);
        const bracket = new THREE.Mesh(bracketGeo, steel);
        bracket.rotation.z = Math.PI / 2;
        bracket.position.set(side * (sideFace - PANEL_T - railFace / 2), RAIL_Y, sideRailZ + end * sideRailLen * 0.43);
        cabin.add(cap, bracket);
      }
    }

    // Car operating panel near the door, on the wall the opening 3/4 view
    // faces: the right wall (+x) for LTR readers, mirrored to -x in RTL.
    const copW = 0.2;
    const copH = 0.86;
    const copY = 1.12;
    const copZ = D / 2 - 0.22;
    const copX = copSide * (sideFace - PANEL_T - 0.006);
    cabin.add(box(0.012, copH, copW, steel, copX, copY, copZ));
    cabin.add(box(0.004, 0.09, 0.13, glass, copX - copSide * 0.008, copY + copH / 2 - 0.1, copZ));
    const buttonGeo = new THREE.CylinderGeometry(0.017, 0.017, 0.006, 28);
    const ringGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.004, 28);
    for (let row = 0; row < 4; row++)
      for (let col = 0; col < 2; col++) {
        const y = copY + 0.16 - row * 0.085;
        const z = copZ + (col === 0 ? -0.045 : 0.045);
        const ring = new THREE.Mesh(ringGeo, steel);
        ring.rotation.z = Math.PI / 2;
        ring.position.set(copX - copSide * 0.007, y, z);
        const button = new THREE.Mesh(buttonGeo, mats.button);
        button.rotation.z = Math.PI / 2;
        button.position.set(copX - copSide * 0.009, y, z);
        cabin.add(ring, button);
      }

    // Contact shadow: one soft quad under the slab.
    const shadowCanvas = document.createElement("canvas");
    shadowCanvas.width = shadowCanvas.height = 128;
    const sctx = shadowCanvas.getContext("2d");
    if (sctx) {
      const g = sctx.createRadialGradient(64, 64, 6, 64, 64, 64);
      g.addColorStop(0, "rgba(15,23,42,0.55)");
      g.addColorStop(0.55, "rgba(15,23,42,0.22)");
      g.addColorStop(1, "rgba(15,23,42,0)");
      sctx.fillStyle = g;
      sctx.fillRect(0, 0, 128, 128);
    }
    const shadowTexture = new THREE.CanvasTexture(shadowCanvas);
    const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false });
    ownMaterials.push(shadowMat);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.9, D * 2.1), shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = -FLOOR_T - 0.002;
    shadow.renderOrder = -1;
    scene.add(shadow);

    /* ------------------------------------------------ texture maps */
    // The studio's own maps, loaded on demand (one decode per role and URL).
    // Every panel is about the same size, so one repeat per role keeps the
    // grain at the studio's scale.
    const loader = new THREE.TextureLoader();
    const loaded = new Map<string, THREE.Texture>();
    const wanted: Record<"wall" | "floor", string | undefined> = { wall: undefined, floor: undefined };
    const repeatOf = { wall: [bw / TEXTURE_TILE_M, panelH / TEXTURE_TILE_M], floor: [W / TEXTURE_TILE_M, D / TEXTURE_TILE_M] };
    const bindMap = (role: "wall" | "floor", url: string | undefined) => {
      wanted[role] = url;
      const material = mats[role];
      const bind = (texture: THREE.Texture | null) => {
        if (disposed || wanted[role] !== url || material.map === texture) return;
        material.map = texture;
        material.needsUpdate = true;
        // The mirror reflects the walls: refresh it once the new grain is on.
        if (!tween) captureMirror();
        requestRender();
      };
      if (!url) return bind(null);
      const key = `${role}:${url}`;
      const cached = loaded.get(key);
      if (cached) return bind(cached);
      loader.load(
        url,
        (texture) => {
          if (disposed) return texture.dispose();
          texture.colorSpace = THREE.SRGBColorSpace;
          texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
          texture.anisotropy = anisotropy;
          texture.repeat.set(repeatOf[role][0], repeatOf[role][1]);
          loaded.set(key, texture);
          bind(texture);
        },
        undefined,
        // A missing map leaves the solid finish, which still reads correctly.
        () => bind(null),
      );
    };

    const captureMirror = () => {
      // Through the open front the capture would see the transparent void and
      // turn the mirror black; the studio room stands in for the landing.
      // The room is HDR and the cube target is not tone-mapped, so shown as-is it
      // blows the mirror out to white: dim and soften it for the capture only.
      mirrorPanel.visible = false;
      scene.background = environment.texture;
      scene.backgroundIntensity = 0.45;
      scene.backgroundBlurriness = 0.35;
      cubeCamera.update(renderer, scene);
      scene.background = null;
      scene.backgroundIntensity = 1;
      scene.backgroundBlurriness = 0;
      mirrorPanel.visible = true;
    };

    // Centre the model vertically around the orbit target.
    const target = new THREE.Vector3(0, H / 2 - 0.08, 0);

    /* ------------------------------------------------ camera + controls */
    const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 40);
    const controls = new OrbitControls(camera, canvas);
    controls.target.copy(target);
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.dampingFactor = 0.1;
    controls.rotateSpeed = 0.7;
    controls.autoRotateSpeed = 0.6;
    controls.autoRotate = initial.current.autoRotate;
    controls.minPolarAngle = THREE.MathUtils.degToRad(60);
    controls.maxPolarAngle = THREE.MathUtils.degToRad(95);
    controls.minAzimuthAngle = -AZIMUTH_LIMIT;
    controls.maxAzimuthAngle = AZIMUTH_LIMIT;
    // OrbitControls claims every touch; let vertical swipes keep scrolling the
    // page so the canvas never traps a phone user. Horizontal drags still orbit.
    canvas.style.touchAction = "pan-y";

    let placed = false;
    const radius = Math.hypot(W / 2, H / 2 + FLOOR_T, D / 2);
    const fit = () => {
      const vFov = THREE.MathUtils.degToRad(camera.fov);
      const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
      const distance = (radius / Math.sin(Math.min(vFov, hFov) / 2)) * 0.94;
      const dir = new THREE.Vector3();
      if (!placed) {
        // First fit: slightly above eye level, a 3/4 turn toward the operating
        // panel's wall (within AZIMUTH_LIMIT). Later fits keep the viewer's angle.
        dir.setFromSphericalCoords(1, THREE.MathUtils.degToRad(72), THREE.MathUtils.degToRad(30 * -copSide));
        placed = true;
      } else {
        dir.subVectors(camera.position, target);
      }
      camera.position.copy(target).add(dir.setLength(distance));
      controls.update();
    };

    /* --------------------------------------------------- render loop */
    let frame = 0;
    let disposed = false;
    let visible = true;
    let last = 0;
    let tween: { from: PresetState; to: PresetState; start: number } | null = null;

    const draw = (now: number) => {
      frame = 0;
      if (disposed) return;
      const delta = last ? Math.min((now - last) / 1000, 0.1) : 1 / 60;
      last = now;

      if (tween) {
        const t = Math.min((now - tween.start) / TWEEN_MS, 1);
        const eased = 1 - Math.pow(1 - t, 3);
        writeState(mats, tween.from, tween.to, eased);
        if (t >= 1) {
          tween = null;
          captureMirror();
        }
      }

      // Ping-pong between the azimuth limits so the open front stays in view.
      if (controls.autoRotate) {
        const az = controls.getAzimuthalAngle();
        if (az >= AZIMUTH_LIMIT - 0.01 && controls.autoRotateSpeed < 0) controls.autoRotateSpeed *= -1;
        else if (az <= -AZIMUTH_LIMIT + 0.01 && controls.autoRotateSpeed > 0) controls.autoRotateSpeed *= -1;
      }
      const moving = controls.update(delta);
      renderer.render(scene, camera);
      if (moving || tween || controls.autoRotate) requestRender();
      else last = 0;
    };
    const requestRender = () => {
      if (!frame && !disposed && visible) frame = requestAnimationFrame(draw);
    };
    controls.addEventListener("change", requestRender);
    const onGrab = () => (canvas.style.cursor = "grabbing");
    const onRelease = () => (canvas.style.cursor = "grab");
    controls.addEventListener("start", onGrab);
    controls.addEventListener("end", onRelease);

    const resize = new ResizeObserver(() => {
      const { clientWidth: w, clientHeight: h } = container;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      fit();
      requestRender();
    });
    resize.observe(container);

    // Pause entirely while scrolled away.
    const seen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (!visible && frame) {
        cancelAnimationFrame(frame);
        frame = 0;
        last = 0;
      }
      requestRender();
    });
    seen.observe(container);

    const lost = (event: Event) => {
      event.preventDefault();
      setFailed(true);
    };
    canvas.addEventListener("webglcontextlost", lost);

    writeState(mats, presetState(initial.current.preset), presetState(initial.current.preset), 1);
    bindMap("wall", initial.current.preset.wall.texture);
    bindMap("floor", initial.current.preset.floor.texture);
    captureMirror();
    api.current = {
      applyPreset: (p) => {
        bindMap("wall", p.wall.texture);
        bindMap("floor", p.floor.texture);
        tween = { from: readState(mats), to: presetState(p), start: performance.now() };
        requestRender();
      },
      setAutoRotate: (on) => {
        controls.autoRotate = on;
        requestRender();
      },
    };

    return () => {
      disposed = true;
      api.current = null;
      cancelAnimationFrame(frame);
      resize.disconnect();
      seen.disconnect();
      controls.removeEventListener("change", requestRender);
      controls.removeEventListener("start", onGrab);
      controls.removeEventListener("end", onRelease);
      controls.dispose();
      canvas.removeEventListener("webglcontextlost", lost);
      const geometries = new Set<THREE.BufferGeometry>();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) geometries.add(obj.geometry);
      });
      geometries.forEach((g) => g.dispose());
      ownMaterials.forEach((m) => m.dispose());
      loaded.forEach((texture) => texture.dispose());
      shadowTexture.dispose();
      mirrorTarget.dispose();
      environment.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    };
  }, []);

  useEffect(() => {
    api.current?.applyPreset(preset);
  }, [preset]);

  useEffect(() => {
    api.current?.setAutoRotate(autoRotate);
  }, [autoRotate]);

  // The host stays mounted even after a failure so the scene's cleanup still
  // runs on unmount; the fallback simply covers it.
  return (
    <div className="relative h-full w-full">
      <div ref={host} className="h-full w-full" />
      {failed && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-muted-foreground">
          <Box className="h-10 w-10 text-primary" aria-hidden />
          <p className="text-sm">
            {L("المعاينة ثلاثية الأبعاد مش مدعومة على المتصفح ده.", "3D preview isn't supported in this browser.")}
          </p>
        </div>
      )}
    </div>
  );
}
