"use client";

/**
 * Photo mode «صورة احترافية»: renders the live scene offline at 2× or 4K with
 * the high-quality path — soft shadows from the ceiling light, a sharper
 * environment, the mirror at full resolution and jittered supersampling —
 * tile by tile (so 4K works within any GPU's drawing-buffer limit), then adds
 * the Montra backdrop and lockup like the PNG export.
 *
 * The live view is suspended for the duration and restored exactly after;
 * the render yields between samples, reports progress and can be cancelled.
 */
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { brandedCanvas } from "@/lib/cabin/export/brand-canvas";
import { presetPose } from "./presets";
import { jitterOffsets, photoSize, tilePlan, type PhotoAngle, type PhotoSize } from "./render-math";
import type { StudioApi } from "./studio-bridge";

export interface PhotoOptions {
  angle: PhotoAngle;
  size: PhotoSize;
  /** Supersamples per pixel (default 4). */
  samples?: number;
  locale: "ar" | "en";
  signal?: AbortSignal;
  /** 0..1 */
  onProgress?: (fraction: number) => void;
}

export class PhotoCancelled extends Error {
  constructor() {
    super("cancelled");
    this.name = "PhotoCancelled";
  }
}

const nextTask = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Renders a photo of the live studio and returns it as a PNG blob. */
export async function renderPhoto(api: StudioApi, opts: PhotoOptions): Promise<{ blob: Blob; width: number; height: number }> {
  const { renderer, scene, camera, ext } = api;
  const realism = api.realism();
  const check = () => {
    if (opts.signal?.aborted) throw new PhotoCancelled();
  };

  const design = api.design();
  const pose = design ? presetPose(opts.angle, design.dimensions, design.doors) : null;
  if (pose && (api.view().exploded || api.view().inside) && !ext.takeover) {
    // A named angle wants the car assembled.
    api.assemble();
    await wait(520);
  }
  check();

  const cssSize = renderer.getSize(new THREE.Vector2());
  const out = photoSize(opts.size, { width: cssSize.x, height: cssSize.y });
  const gl = renderer.getContext();
  // Without a GPU (software GL) a supersampled, shadowed 4K frame takes minutes:
  // keep the sharper environment and the mirror, drop shadows and extra samples.
  const lite = softwareGl(gl) && !forceFullQuality();
  const samples = lite ? 1 : Math.max(1, Math.min(16, opts.samples ?? 4));
  const maxTile = Math.max(
    256,
    Math.min(2048, gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) as number, ...((gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array) ?? [2048])),
  );

  const saved = {
    position: camera.position.clone(),
    quaternion: camera.quaternion.clone(),
    fov: camera.fov,
    aspect: camera.aspect,
    view: camera.view ? { ...camera.view } : null,
    size: cssSize.clone(),
    ratio: renderer.getPixelRatio(),
    clear: renderer.getClearColor(new THREE.Color()),
    clearAlpha: renderer.getClearAlpha(),
    environment: scene.environment,
    takeover: ext.takeover,
    doorsClosed: realism?.isDoorsClosed() ?? false,
    materials: new Map<THREE.Mesh, THREE.Material | THREE.Material[]>(),
  };

  ext.suspended = true;
  ext.takeover = true;
  const pmrem = new THREE.PMREMGenerator(renderer);
  let sharpEnv: THREE.WebGLRenderTarget | null = null;
  try {
    // A sharper reflection environment than the interactive one.
    const room = new RoomEnvironment();
    sharpEnv = pmrem.fromScene(room, 0.02, 0.1, 100, { size: 512 });
    room.dispose();
    scene.environment = sharpEnv.texture;

    if (pose) {
      camera.position.set(...pose.position);
      camera.lookAt(new THREE.Vector3(...pose.target));
      camera.fov = pose.fov;
      // Every wall solid for a named angle; "current" keeps what is on screen.
      api.cabin.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.userData.solid) {
          saved.materials.set(obj, obj.material);
          obj.material = obj.userData.solid;
        }
      });
    }
    const closeDoors = opts.angle === "corner" || opts.angle === "inside";
    if (closeDoors) realism?.setDoorsClosed(true);
    if (!lite) {
      realism?.setShadows(true);
      // The light and the car stand still: one shadow pass serves every tile and sample.
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = true;
    }
    realism?.beforeRender({ exploded: api.view().exploded && !pose });
    realism?.setReflectorResolution(Math.min(out.width, 2048), Math.min(out.height, 2048));

    renderer.setPixelRatio(1);
    renderer.setClearColor(api.background, 0);
    camera.aspect = out.width / out.height;

    const target = document.createElement("canvas");
    target.width = out.width;
    target.height = out.height;
    const targetCtx = target.getContext("2d");
    const tileCanvas = document.createElement("canvas");
    const tileCtx = tileCanvas.getContext("2d");
    if (!targetCtx || !tileCtx) throw new Error("2D canvas unavailable");

    const tiles = tilePlan(out.width, out.height, maxTile);
    const jitter = jitterOffsets(samples);
    const total = tiles.length * jitter.length;
    let done = 0;
    for (const tile of tiles) {
      renderer.setSize(tile.width, tile.height, false);
      tileCanvas.width = tile.width;
      tileCanvas.height = tile.height;
      tileCtx.clearRect(0, 0, tile.width, tile.height);
      for (let j = 0; j < jitter.length; j++) {
        check();
        const [jx, jy] = jitter[j];
        camera.setViewOffset(out.width, out.height, tile.x + jx, tile.y + jy, tile.width, tile.height);
        camera.updateProjectionMatrix();
        renderer.render(scene, camera);
        // Running mean: sample j weighs 1/(j+1). Read in the same task, while the buffer is intact.
        tileCtx.globalAlpha = 1 / (j + 1);
        tileCtx.drawImage(renderer.domElement, 0, 0);
        done++;
        opts.onProgress?.(done / (total + 1));
        await nextTask();
      }
      tileCtx.globalAlpha = 1;
      targetCtx.drawImage(tileCanvas, tile.x, tile.y);
    }
    check();

    const branded =
      brandedCanvas(target, {
        background: api.background,
        locale: opts.locale,
        fontFamily: getComputedStyle(document.body).fontFamily,
      }) ?? target;
    const blob = await new Promise<Blob | null>((resolve) => branded.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("encode failed");
    opts.onProgress?.(1);
    return { blob, width: out.width, height: out.height };
  } finally {
    renderer.shadowMap.autoUpdate = true;
    if (!lite) realism?.setShadows(false);
    realism?.setDoorsClosed(saved.doorsClosed);
    saved.materials.forEach((material, mesh) => (mesh.material = material));
    scene.environment = saved.environment;
    sharpEnv?.dispose();
    pmrem.dispose();
    camera.clearViewOffset();
    if (saved.view) camera.setViewOffset(saved.view.fullWidth, saved.view.fullHeight, saved.view.offsetX, saved.view.offsetY, saved.view.width, saved.view.height);
    camera.position.copy(saved.position);
    camera.quaternion.copy(saved.quaternion);
    camera.fov = saved.fov;
    camera.aspect = saved.aspect;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(saved.ratio);
    renderer.setSize(saved.size.x, saved.size.y, false);
    renderer.setClearColor(saved.clear, saved.clearAlpha);
    ext.takeover = saved.takeover;
    ext.suspended = false;
    api.requestRender();
  }
}

/** A CPU rasteriser (SwiftShader, llvmpipe…) rather than a GPU. */
export function softwareGl(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
    return /swiftshader|llvmpipe|softpipe|software/i.test(name);
  } catch {
    return false;
  }
}

/** Developer override for checking the full path on a GPU-less machine: localStorage "montra-photo-quality" = "full". */
function forceFullQuality(): boolean {
  try {
    return window.localStorage.getItem("montra-photo-quality") === "full";
  } catch {
    return false;
  }
}
