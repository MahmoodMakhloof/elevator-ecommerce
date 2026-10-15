"use client";

/**
 * Realistic thumbnails of reference designs: the same cabin builder and
 * realism pass as the studio, rendered offscreen from inside the car to a
 * small WebP. One shared WebGL context, one design at a time in idle time,
 * cached in memory and in sessionStorage by design key; the context is let go
 * after a few idle seconds. Devices without a GPU (WebGL refused with a
 * major performance caveat) get nothing here and keep the SVG illustration.
 */
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { buildCabin, type CabinBuildTarget } from "@/components/cabin/Cabin3DView";
import { appearanceOf } from "@/lib/cabin/appearance";
import { WALLS } from "@/lib/cabin/geometry";
import { isProceduralReady } from "@/lib/cabin/materials-gen/browser";
import type { CabinCatalog, CabinModel } from "@/lib/cabin/types";
import { presetPose } from "./presets";
import { forceFullQuality, liteRendering } from "./quality";
import { createRealism } from "./realism";
import { thumbDesign } from "./thumb-design";
import { modelThumbKey, readThumb, writeThumb } from "./thumb-cache";

export const THUMB_WIDTH = 480;
export const THUMB_HEIGHT = 300;
const SUPERSAMPLE = 2;
const BACKGROUND = "#f4f5f7";


/* ------------------------------------------------------------------ renderer */

interface Offscreen {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  environment: THREE.WebGLRenderTarget;
}

let offscreen: Offscreen | null = null;
let unavailable = false;
/** How long the last thumbnail's draw (shader compile + render + readback) blocked the page. */
let lastDrawMs = 0;
const SLOW_DRAW_MS = 450;
let releaseTimer: ReturnType<typeof setTimeout> | null = null;

function acquire(): Offscreen | null {
  if (offscreen) return offscreen;
  if (unavailable) return null;
  try {
    const canvas = document.createElement("canvas");
    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      // A software rasteriser would block the page for seconds per picture.
      failIfMajorPerformanceCaveat: !forceFullQuality(),
      powerPreference: "low-power",
    });
    if (liteRendering(renderer.getContext())) {
      // Not every browser flags a CPU rasteriser as a performance caveat.
      renderer.dispose();
      renderer.forceContextLoss();
      unavailable = true;
      return null;
    }
    renderer.setPixelRatio(1);
    renderer.setSize(THUMB_WIDTH * SUPERSAMPLE, THUMB_HEIGHT * SUPERSAMPLE, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setClearColor(BACKGROUND, 1);
    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const environment = pmrem.fromScene(room, 0.04);
    room.dispose();
    pmrem.dispose();
    scene.environment = environment.texture;
    scene.background = new THREE.Color(BACKGROUND);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x70767c, 0.7));
    const sun = new THREE.DirectionalLight(0xffffff, 1.1);
    sun.position.set(2.5, 5, 4);
    scene.add(sun);
    const camera = new THREE.PerspectiveCamera(70, THUMB_WIDTH / THUMB_HEIGHT, 0.02, 60);
    offscreen = { renderer, scene, camera, environment };
    return offscreen;
  } catch {
    unavailable = true;
    return null;
  }
}

function scheduleRelease() {
  if (releaseTimer) clearTimeout(releaseTimer);
  releaseTimer = setTimeout(() => {
    if (!offscreen || queue.length || running) return;
    offscreen.environment.dispose();
    offscreen.renderer.dispose();
    offscreen.renderer.forceContextLoss();
    offscreen = null;
  }, 8000);
}

/** Waits until the build stops asking for redraws (textures and relief landed), at most `max` ms. */
function settle(lastChange: () => number, max = 4000): Promise<void> {
  const started = performance.now();
  return new Promise((resolve) => {
    const check = () => {
      const now = performance.now();
      if (now - lastChange() > 350 || now - started > max) resolve();
      else setTimeout(check, 120);
    };
    setTimeout(check, 200);
  });
}

async function renderThumb(model: CabinModel, catalog: CabinCatalog): Promise<string | null> {
  const gl = acquire();
  if (!gl) return null;
  const { renderer, scene, camera } = gl;
  const design = thumbDesign(model, catalog);

  const cabin = new THREE.Group();
  const parts = new Map<string, { group: THREE.Group }>();
  for (const name of ["FLOOR", "CEILING", ...WALLS]) {
    const group = new THREE.Group();
    group.name = name;
    cabin.add(group);
    parts.set(name, { group });
  }
  const interiorLight = new THREE.PointLight(0xfff1d6, 1.2, 4, 1.6);
  const shadow = new THREE.Mesh();
  scene.add(cabin, interiorLight);
  const materials = new Map<string, THREE.MeshStandardMaterial>();
  let changed = performance.now();
  const target: CabinBuildTarget = {
    parts,
    interiorLight,
    shadow,
    size: { w: 1, d: 1, h: 1 },
    requestRender: () => {
      changed = performance.now();
    },
    material: (key, make) => {
      let m = materials.get(key);
      if (!m) {
        m = make();
        materials.set(key, m);
      }
      return m;
    },
  };
  const realism = createRealism({
    renderer,
    scene,
    cabin,
    parts,
    interiorLight,
    requestRender: target.requestRender,
    background: BACKGROUND,
  });
  try {
    buildCabin(target, design.dimensions, design.doors, catalog, design.selections, null, null, design.elevatorType, design.layout);
    realism.afterBuild(design);
    realism.setDoorsClosed(true);
    // Generated finishes land in idle time: wait for every chosen one, then for their relief.
    const options = new Map(catalog.groups.flatMap((g) => g.options.map((o) => [o.id, o] as const)));
    const specs = Object.values(design.selections)
      .flat()
      .map((id) => appearanceOf(options.get(id)).procedural)
      .filter((spec): spec is NonNullable<typeof spec> => !!spec);
    const started = performance.now();
    while (!specs.every((spec) => isProceduralReady(spec, 512)) && performance.now() - started < 6000)
      await new Promise((r) => setTimeout(r, 120));
    await settle(() => changed);

    const pose = presetPose("inside", design.dimensions, design.doors)!;
    camera.position.set(...pose.position);
    camera.lookAt(new THREE.Vector3(...pose.target));
    camera.fov = pose.fov - 6;
    camera.aspect = THUMB_WIDTH / THUMB_HEIGHT;
    camera.updateProjectionMatrix();
    realism.setShadows(true);
    realism.setReflectorResolution(THUMB_WIDTH, THUMB_HEIGHT);
    realism.beforeRender();
    const drawStart = performance.now();
    renderer.render(scene, camera);

    // Downsample the 2× frame (supersampling), in the same task as the draw.
    const out = document.createElement("canvas");
    out.width = THUMB_WIDTH;
    out.height = THUMB_HEIGHT;
    const ctx = out.getContext("2d");
    if (!ctx) return null;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(renderer.domElement, 0, 0, THUMB_WIDTH, THUMB_HEIGHT);
    lastDrawMs = performance.now() - drawStart;
    const url = out.toDataURL("image/webp", 0.82);
    return url.startsWith("data:image/webp") || url.startsWith("data:image/png") ? url : null;
  } finally {
    realism.dispose();
    scene.remove(cabin, interiorLight);
    cabin.traverse((obj) => {
      if (obj instanceof THREE.Mesh) obj.geometry.dispose();
    });
    materials.forEach((m) => m.dispose());
    interiorLight.dispose();
  }
}

/* --------------------------------------------------------------------- queue */

interface Job {
  key: string;
  model: CabinModel;
  catalog: CabinCatalog;
  listeners: Set<(url: string) => void>;
}

const queue: Job[] = [];
let running = false;

const idle: (cb: () => void) => void =
  typeof window !== "undefined" && "requestIdleCallback" in window
    ? (cb) =>
        (window as Window & { requestIdleCallback: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback(cb, {
          timeout: 1500,
        })
    : (cb) => setTimeout(cb, 200);

function pump() {
  if (running || !queue.length) return;
  running = true;
  idle(async () => {
    const job = queue.shift();
    try {
      if (job && job.listeners.size) {
        const url = await renderThumb(job.model, job.catalog);
        // A device that needs this long for the draw itself (beyond the
        // settle wait) would stutter through a grid: keep the illustrations.
        if (lastDrawMs > SLOW_DRAW_MS && !forceFullQuality()) unavailable = true;
        if (url) {
          writeThumb(job.key, url);
          job.listeners.forEach((l) => l(url));
        }
      }
    } catch {
      /* this one stays an illustration */
    } finally {
      running = false;
      if (queue.length && !unavailable) pump();
      else scheduleRelease();
    }
  });
}

/**
 * Asks for a model's thumbnail; `onReady` gets its data URL once rendered
 * (immediately when cached). Returns a cancel function — call it when the
 * card scrolls away or unmounts.
 */
export function requestThumbnail(model: CabinModel, catalog: CabinCatalog, onReady: (url: string) => void): () => void {
  const key = modelThumbKey(model, catalog);
  const hit = readThumb(key);
  if (hit) {
    onReady(hit);
    return () => {};
  }
  if (unavailable) return () => {};
  let job = queue.find((j) => j.key === key);
  if (!job) {
    job = { key, model, catalog, listeners: new Set() };
    queue.push(job);
  }
  job.listeners.add(onReady);
  pump();
  const mine = job;
  return () => {
    mine.listeners.delete(onReady);
    if (!mine.listeners.size) {
      const i = queue.indexOf(mine);
      if (i >= 0) queue.splice(i, 1);
    }
  };
}
