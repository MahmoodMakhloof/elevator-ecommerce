"use client";

import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { Eye, Home, Layers, RotateCcw, ScanEye } from "lucide-react";
import {
  DEFAULT_DOOR_WIDTH,
  useCabinDesignStore,
} from "@/lib/store/cabinDesign.store";
import { dragOffset, grabbedIndex, isDraggable } from "@/lib/cabin/quick-parts";
import { brandedSnapshot } from "@/lib/cabin/export/brand-canvas";
import { drawDimensionLines, mmLabel, type DimensionLine, type Px } from "@/lib/cabin/export/dimension-overlay";
import { materialAppearance } from "@/lib/cabin/materials";
import { ceilingMaskCanvas, whenProceduralReady } from "@/lib/cabin/materials-gen/browser";
import { specHash } from "@/lib/cabin/materials-gen";
import { groupForSlot, pickBySlot } from "@/lib/cabin/slots";
import {
  type CabinLayout,
  type CopDetails,
  type LightTemperature,
} from "@/lib/cabin/layout";
/* ── design control v2: element builders (lib/cabin/elements) ── */
import {
  featurePanelsOf,
  handrailSegments,
  LANDING_DEFAULT,
  ledEdgesOf,
  mirrorsOf,
  panelBand,
  wrappedEnds,
} from "@/lib/cabin/layout-pro";
import type { ElementKit } from "@/lib/cabin/elements/kit";
import { buildWallPanelling } from "@/lib/cabin/elements/wall-panels";
import { buildFeaturePanel, buildHandrailRun, buildMirror } from "@/lib/cabin/elements/fixtures";
import { buildCeilingFrame, buildCeilingLights, buildCorners, buildFloorInlay, dropCeiling } from "@/lib/cabin/elements/surfaces";
import { buildLanding, decorateLeaf } from "@/lib/cabin/elements/doors";
import {
  cabinCarriesDoorLeaves,
  COP_WIDTH_MM,
  findDoorSlot,
  wallLengthMm,
  WALLS,
  type CopPlacement,
  type Dimensions,
  type DoorOpening,
  type DoorPlacement,
  type WallId,
} from "@/lib/cabin/geometry";
import type { CabinCatalog, CabinOption, ElevatorType } from "@/lib/cabin/types";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
// --- immersive extensions (lib/cabin/three): bridge, realism pass, surface relief ---
import { attachStudio, createStudioExt, type BuiltDesign, type StudioExt } from "@/lib/cabin/three/studio-bridge";
import { installRealism } from "@/lib/cabin/three/realism";
import { useImmersiveStore } from "@/lib/cabin/three/immersive.store";
import { publishViewControls } from "@/lib/cabin/three/view-controls";
import { decoratePhoto, decorateProcedural, releaseSurfaceTextures } from "@/lib/cabin/three/surface-textures";
import { boxCorners, fitCamera, NO_INSETS, type FrameInsets } from "@/lib/cabin/three/camera-fit";
import { finishResponse } from "@/lib/cabin/three/finish-response";
// --- end immersive extensions ---

/**
 * The cabin studio.
 *
 * One renderer, scene and environment live for as long as the studio is on
 * screen; a design edit only rebuilds the small cabin group (a few dozen boxes)
 * and reuses cached materials and textures. Nothing renders unless the camera,
 * the design or an animation changed, so an idle studio costs no GPU time.
 *
 * Model space: metres, floor at y = 0, cabin centred on x/z, FRONT faces +z.
 * Each wall is built in its own frame — x runs along the wall from 0 to its
 * interior length, z points out of the cabin — so openings are cut the same way
 * on every wall.
 */

const WALL_T = 0.04;
const CEILING_T = 0.06;
const FLOOR_T = 0.08;
const EXPLODE = 0.55;
const TEXTURE_TILE_M = 2.4;
const SNAPSHOT_BACKGROUND = "#f4f5f7";

type Frame = { position: THREE.Vector3; rotation: number; flip: boolean };

/** Where each wall's frame sits, and whether its x axis runs against the plan's offsets. */
function wallFrame(wall: WallId, w: number, d: number): Frame {
  switch (wall) {
    case "FRONT":
      return { position: new THREE.Vector3(-w / 2, 0, d / 2), rotation: 0, flip: false };
    case "BACK":
      return { position: new THREE.Vector3(w / 2, 0, -d / 2), rotation: Math.PI, flip: true };
    case "LEFT":
      return { position: new THREE.Vector3(-w / 2, 0, -d / 2), rotation: -Math.PI / 2, flip: false };
    case "RIGHT":
      return { position: new THREE.Vector3(w / 2, 0, d / 2), rotation: Math.PI / 2, flip: true };
  }
}

const OUTWARD: Record<WallId, THREE.Vector3> = {
  FRONT: new THREE.Vector3(0, 0, 1),
  BACK: new THREE.Vector3(0, 0, -1),
  LEFT: new THREE.Vector3(-1, 0, 0),
  RIGHT: new THREE.Vector3(1, 0, 0),
};

const toCamera = new THREE.Vector3();

/**
 * See-through walls: with `fade` on, whichever walls face the camera turn
 * translucent (the ceiling never does); off, every wall is solid.
 */
function fadeFacingWalls(
  parts: Map<string, { group: THREE.Group }>,
  camera: THREE.Camera,
  target: THREE.Vector3,
  fade: boolean,
) {
  toCamera.copy(camera.position).sub(target).setY(0).normalize();
  for (const wall of WALLS) {
    const faded = fade && OUTWARD[wall].dot(toCamera) > 0.35;
    parts.get(wall)!.group.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh) || !obj.userData.solid) return;
      obj.material = faded ? obj.userData.faded : obj.userData.solid;
    });
  }
}

/**
 * Width, depth and height lines for an outside view, on the floor edges nearest
 * the camera (set off from the car so they never cross it) and up the corner
 * at the far end of the width line, projected to canvas pixels.
 */
function dimensionLines(
  camera: THREE.Camera,
  size: { w: number; d: number; h: number },
  mm: { widthMm: number; depthMm: number; heightMm: number },
  canvas: { width: number; height: number },
): DimensionLine[] {
  const { w, d, h } = size;
  const xs = camera.position.x >= 0 ? 1 : -1;
  const zs = camera.position.z >= 0 ? 1 : -1;
  const gap = 0.12;
  const px = (x: number, y: number, z: number): Px => {
    const v = new THREE.Vector3(x, y, z).project(camera);
    return [((v.x + 1) / 2) * canvas.width, ((1 - v.y) / 2) * canvas.height];
  };
  const zFront = zs * (d / 2 + gap);
  const xSide = xs * (w / 2 + gap);
  return [
    { a: px(-w / 2, 0, zFront), b: px(w / 2, 0, zFront), label: mmLabel(mm.widthMm) },
    { a: px(xSide, 0, -d / 2), b: px(xSide, 0, d / 2), label: mmLabel(mm.depthMm) },
    { a: px(-xs * (w / 2 + gap), 0, zs * (d / 2)), b: px(-xs * (w / 2 + gap), h, zs * (d / 2)), label: mmLabel(mm.heightMm) },
  ];
}

/** Textures outlive a studio mount: switching to the plan and back reuses the decoded image. */
const textureCache = new Map<string, THREE.Texture>();
function whenTextureReady(url: string, onReady: (texture: THREE.Texture) => void) {
  const cached = textureCache.get(url);
  if (cached) {
    if (cached.image) onReady(cached);
    else {
      const once = () => {
        cached.removeEventListener("ready" as never, once);
        onReady(cached);
      };
      cached.addEventListener("ready" as never, once);
    }
    return;
  }
  const texture = new THREE.TextureLoader().load(
    url,
    (t) => {
      t.needsUpdate = true;
      t.dispatchEvent({ type: "ready" } as never);
    },
    undefined,
    () => {
      /* A missing upload leaves the solid finish, which is still usable. */
      textureCache.delete(url);
    },
  );
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  textureCache.set(url, texture);
  whenTextureReady(url, onReady);
}

/** A three.js texture over a generated canvas, shared through the same cache as photos. */
function canvasTexture(key: string, canvas: HTMLCanvasElement, color: boolean): THREE.Texture {
  const hit = textureCache.get(key);
  if (hit) return hit;
  const texture = new THREE.CanvasTexture(canvas);
  if (color) texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  textureCache.set(key, texture);
  return texture;
}

/** The cove light's wash: an additive gradient, bright at the ceiling, fading down the wall. */
function coveWash(
  plain: (key: string, params: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial,
  temperature: LightTemperature,
  emissive: string,
  level: number,
) {
  const key = "cove-wash:v2";
  let texture = textureCache.get(key);
  if (!texture) {
    const c = document.createElement("canvas");
    c.width = 4;
    c.height = 64;
    const g = c.getContext("2d");
    if (g) {
      // Emissive maps read colour, not alpha: bright at the ceiling, black (adds nothing) below.
      const gradient = g.createLinearGradient(0, 0, 0, 64);
      gradient.addColorStop(0, "rgb(255,255,255)");
      gradient.addColorStop(0.35, "rgb(90,90,90)");
      gradient.addColorStop(1, "rgb(0,0,0)");
      g.fillStyle = gradient;
      g.fillRect(0, 0, 4, 64);
    }
    texture = canvasTexture(key, c, false);
    texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  }
  const m = plain(`cove-wash:${temperature}`, {
    color: "#000000",
    emissive,
    emissiveMap: texture,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    roughness: 1,
    metalness: 0,
  });
  m.emissiveIntensity = 0.38 * Math.min(1.25, level);
  return m;
}

/** Box whose UVs are in world units, so grain and veins keep their scale on any panel size. */
function worldBox(sx: number, sy: number, sz: number, tile = TEXTURE_TILE_M) {
  const geometry = new THREE.BoxGeometry(sx, sy, sz);
  const uv = geometry.attributes.uv as THREE.BufferAttribute;
  // BoxGeometry faces: ±x (z by y), ±y (x by z), ±z (x by y), four vertices each.
  const faces: Array<[number, number]> = [
    [sz, sy], [sz, sy], [sx, sz], [sx, sz], [sx, sy], [sx, sy],
  ];
  faces.forEach(([u, v], face) => {
    for (let i = face * 4; i < face * 4 + 4; i++)
      uv.setXY(i, (uv.getX(i) * u) / tile, (uv.getY(i) * v) / tile);
  });
  return geometry;
}

/** The parts of the cabin a click can pick (besides a door). */
export type Cabin3DSurface = "WALL" | "CEILING" | "FLOOR" | "COP" | "MIRROR" | "HANDRAIL" | "FEATURE_PANEL";

/** What a click on the model picked: a door, or one of the cabin's surfaces (a wall names which). */
export type Cabin3DSelection =
  | { kind: "door"; id: string }
  /** `index`: which mirror or feature panel, when there are several. */
  | { kind: "surface"; slot: Cabin3DSurface; wall?: WallId; index?: number };

/**
 * The key a picked part highlights under: `WALL:BACK`, `DOOR:<id>`, `CEILING`,
 * `FLOOR`, `COP`, `MIRROR`, `HANDRAIL`, `FEATURE_PANEL`.
 */
export function pickKeyOf(selection: Cabin3DSelection): string {
  if (selection.kind === "door") return `DOOR:${selection.id}`;
  return selection.slot === "WALL" && selection.wall ? `WALL:${selection.wall}` : selection.slot;
}

/** The other way round: the part a highlight key names. */
export function selectionOfKey(key: string): Cabin3DSelection {
  if (key.startsWith("DOOR:")) return { kind: "door", id: key.slice(5) };
  if (key.startsWith("WALL:")) return { kind: "surface", slot: "WALL", wall: key.slice(5) as WallId };
  return { kind: "surface", slot: key as Cabin3DSurface };
}

/** A mesh's highlight key from its tags, or null for an untagged one. */
function meshKey(data: Record<string, unknown>): string | null {
  if (data.doorId) return `DOOR:${data.doorId as string}`;
  if (data.surface) return data.surface as string;
  if (data.wall) return `WALL:${data.wall as string}`;
  return null;
}

/** Tinted twins of materials (selected / hovered), and the material each tints. */
const tintBase = new WeakMap<THREE.Material, THREE.Material>();
const SELECT_TINT = "#2f6bff";

/**
 * Tints the parts whose key is selected or hovered (an emissive wash, so the
 * finish still reads) and untints everything else. Runs after the x-ray pass,
 * which resets the walls to their solid/faded materials.
 */
function applyHighlight(
  cabin: THREE.Object3D,
  keys: { selected: string | null; hover: string | null },
  material: Studio["material"],
) {
  cabin.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const current = obj.material as THREE.MeshStandardMaterial;
    const base = (tintBase.get(current) ?? current) as THREE.MeshStandardMaterial;
    const key = meshKey(obj.userData);
    const level = key && key === keys.selected ? "sel" : key && key === keys.hover ? "hover" : null;
    let next: THREE.Material = base;
    if (level && base instanceof THREE.MeshStandardMaterial) {
      next = material(`tint:${level}:${base.uuid}`, () => {
        const m = base.clone();
        m.userData = {};
        m.emissive = new THREE.Color(SELECT_TINT);
        m.emissiveIntensity = level === "sel" ? 0.32 : 0.16;
        // Keeps a late-loading texture in step with the material it tints.
        ((base.userData.fades as THREE.Material[] | undefined) ?? []).push(m);
        tintBase.set(m, base);
        return m;
      });
    }
    if (obj.material !== next) obj.material = next;
  });
}

/** Outlines every visible mesh tagged `key` (one box round them all); hidden when nothing matches. */
function outlinePart(cabin: THREE.Object3D, outline: THREE.Box3Helper, key: string | null) {
  outline.box.makeEmpty();
  if (key) {
    cabin.updateMatrixWorld();
    cabin.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.visible && meshKey(obj.userData) === key) outline.box.expandByObject(obj);
    });
  }
  outline.visible = !outline.box.isEmpty();
  if (outline.visible) outline.box.expandByScalar(0.012);
}

/** Ceiling-light colour per lighting temperature (3000 / 4000 / 6000 K). */
const LIGHT_COLOR: Record<LightTemperature, string> = { WARM: "#ffb978", NEUTRAL: "#fff1e0", COOL: "#c4dbff" };
/** The lit panels' own colour and glow per temperature. */
const GLOW_COLOR: Record<LightTemperature, [string, string]> = {
  WARM: ["#ffe6c2", "#ffc982"],
  NEUTRAL: ["#fff7e0", "#fff0c5"],
  COOL: ["#f1f6ff", "#d6e6ff"],
};

export interface Cabin3DHandle {
  /** The current view as a PNG data URL, optionally at a fixed pixel size; null when 3D is unavailable. */
  /**
   * `walls`: "solid" (default) captures every wall solid, as if x-ray were off;
   * "xray" makes the walls facing the camera see-through so the inside shows,
   * whatever the live x-ray toggle says. Standing inside, walls stay solid.
   * `view`: "inside" captures from the doorway looking down the car (null
   * while the live view already stands inside).
   * `dimensions`: width, depth and height lines over an outside view.
   */
  /** `brand` (default true) adds the Montra backdrop wordmark and corner lockup (see lib/cabin/export/brand). */
  snapshot: (opts?: {
    width?: number;
    height?: number;
    walls?: "solid" | "xray";
    view?: "current" | "inside";
    dimensions?: boolean;
    brand?: boolean;
  }) => string | null;
}

export interface Cabin3DViewProps {
  addMode?: boolean;
  /** The highlight key of the part being edited (see pickKeyOf), tinted in the view. */
  highlight?: string | null;
  /** Hovering a pickable part tints it (desktop pointers only). */
  hover?: boolean;
  onPlaceDoor?: (wall: WallId, offsetMm: number) => void;
  /** `at`: the tap, in CSS px inside the canvas. */
  onSelect?: (target: Cabin3DSelection, at: { x: number; y: number }) => void;
  /** A tap that met nothing of the cabin. */
  onMiss?: () => void;
  /** The part whose edit point is at a spot of the canvas (CSS px); it wins over the surface behind it. */
  partAt?: (x: number, y: number) => string | null;
  /**
   * Doors, the control panel, mirrors and feature panels slide along their wall when dragged — only the part
   * already selected (`highlight`), so a drag anywhere else still turns the cabin.
   */
  draggable?: boolean;
  /** Classes for the outer frame, e.g. `h-full` so the view fills its container. */
  className?: string;
  /** Studio layout: no header/footer, fills its frame, camera buttons as a small floating pill. */
  compact?: boolean;
  /** Called once when WebGL is missing or its context is lost, so the host can switch to a 2D view. */
  onUnavailable?: () => void;
  /** Show the landing outside each entrance (the Landing tool is open) and look at it from the lobby. */
  landing?: boolean;
  /**
   * Compact only: extra classes for the floating camera pill (the studio hides
   * it on phones, where its toolbar drives the same toggles through
   * lib/cabin/three/view-controls), and for the door-placement hint.
   */
  toolbarClassName?: string;
  hintClassName?: string;
  /**
   * Canvas edges (CSS px) that the host covers with floating controls: the
   * outside view frames the whole cabin inside what is left (see camera-fit).
   */
  frameInsets?: FrameInsets;
}

interface Studio {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  cabin: THREE.Group;
  parts: Map<string, { group: THREE.Group }>;
  ghost: THREE.Mesh;
  shadow: THREE.Mesh;
  interiorLight: THREE.PointLight;
  ambient: THREE.HemisphereLight;
  outline: THREE.Box3Helper;
  material: (key: string, make: () => THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial;
  requestRender: () => void;
  fit: (keepDirection: boolean) => void;
  size: { w: number; d: number; h: number };
  /** Immersive extension points (walk-in, photo, realism): see lib/cabin/three/studio-bridge. */
  ext: StudioExt;
}

/** What buildCabin needs of a studio; the offscreen thumbnail renderer provides the same. */
/** What buildCabin needs. `ambient` is optional: offscreen renders (thumbnails) bring their own lights. */
export type CabinBuildTarget = Pick<Studio, "parts" | "material" | "requestRender" | "interiorLight" | "shadow" | "size"> &
  Partial<Pick<Studio, "ambient">>;

const Cabin3DView = forwardRef<Cabin3DHandle, Cabin3DViewProps>(function Cabin3DView(
  {
    addMode = false,
    highlight = null,
    hover = false,
    onPlaceDoor,
    onSelect,
    onMiss,
    partAt,
    draggable = false,
    className,
    compact = false,
    onUnavailable,
    landing = false,
    toolbarClassName,
    hintClassName,
    frameInsets = NO_INSETS,
  },
  ref,
) {
  const host = useRef<HTMLDivElement>(null);
  const studio = useRef<Studio | null>(null);
  /** A 2D copy of the last frame laid over the canvas, faded out after a finish change. */
  const fadeLayer = useRef<HTMLCanvasElement | null>(null);
  const dimensions = useCabinDesignStore((s) => s.dimensions);
  const doors = useCabinDesignStore((s) => s.doors);
  const catalog = useCabinDesignStore((s) => s.catalog);
  const selections = useCabinDesignStore((s) => s.selections);
  const selectedDoorId = useCabinDesignStore((s) => s.selectedDoorId);
  const selectDoor = useCabinDesignStore((s) => s.selectDoor);
  const cop = useCabinDesignStore((s) => s.cop);
  const elevatorType = useCabinDesignStore((s) => s.elevatorType);
  const rawLayout = useCabinDesignStore((s) => s.layout);
  // The placement in force (the customer's, or Montra's recommendation), which
  // follows doors, panel and chosen fixtures — recomputed only when they change.
  const layout = useMemo(
    () => useCabinDesignStore.getState().effectiveLayout(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rawLayout, dimensions, doors, cop, selections, catalog],
  );
  const [exploded, setExploded] = useState(false);
  const [xray, setXray] = useState(true);
  const [inside, setInside] = useState(false);
  const [failed, setFailed] = useState(false);
  /** Where a dragged part is on its wall, shown beside the finger. */
  const [readout, setReadout] = useState<{ x: number; y: number; edgeMm: number | null } | null>(null);
  const walkIn = useImmersiveStore((s) => s.walkIn);
  const unavailable = useRef(onUnavailable);
  useEffect(() => {
    unavailable.current = onUnavailable;
  }, [onUnavailable]);
  useEffect(() => {
    if (failed) unavailable.current?.();
  }, [failed]);
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const snapshotLocale = useRef(locale);
  useEffect(() => {
    snapshotLocale.current = locale;
  }, [locale]);

  /** The design last built into the scene (immersive extensions read it). */
  const builtDesign = useRef<BuiltDesign | null>(null);
  // Latest values for the long-lived event handlers, without re-creating the studio.
  const live = useRef({ addMode, onPlaceDoor, onSelect, onMiss, partAt, draggable, doors, dimensions, selectDoor, xray, inside, exploded, compact, highlight, hover, landing, frameInsets });
  useEffect(() => {
    live.current = { addMode, onPlaceDoor, onSelect, onMiss, partAt, draggable, doors, dimensions, selectDoor, xray, inside, exploded, compact, highlight, hover, landing, frameInsets };
  });

  useImperativeHandle(ref, () => ({
    snapshot: (opts) => {
      const s = studio.current;
      if (!s) return null;
      const { renderer, scene, camera } = s;
      if (renderer.getContext().isContextLost()) return null;
      const resized = !!(opts?.width || opts?.height);
      const size = renderer.getSize(new THREE.Vector2());
      const ratio = renderer.getPixelRatio();
      const aspect = camera.aspect;
      const clearColor = renderer.getClearColor(new THREE.Color());
      const clearAlpha = renderer.getClearAlpha();
      const inside = opts?.view === "inside";
      if (inside && live.current.inside) return null;
      const pose = { position: camera.position.clone(), quaternion: camera.quaternion.clone(), fov: camera.fov };
      try {
        const branded = opts?.brand ?? true;
        // An exported image needs an opaque backdrop: the live canvas is transparent.
        // Branded, the render stays transparent and the backdrop (with the faint
        // MONTRA behind the cabin) is composed under it.
        renderer.setClearColor(SNAPSHOT_BACKGROUND, branded ? 0 : 1);
        // Walls for the capture only; the next draw re-applies the live x-ray.
        const xray = opts?.walls === "xray" && !live.current.inside && !inside;
        if (inside) {
          // Standing in the doorway, a little off-centre and above eye height,
          // looking down the car: floor, both side walls and the back wall in one shot.
          const { w, d, h } = s.size;
          camera.fov = 80;
          camera.position.set(-w * 0.22, Math.min(1.7, h * 0.7), d / 2 - 0.05);
          camera.lookAt(w * 0.08, h * 0.4, -d / 2);
        }
        fadeFacingWalls(s.parts, camera, s.controls.target, xray);
        // An export never carries the editing tint or outline.
        applyHighlight(s.cabin, { selected: null, hover: null }, s.material);
        s.outline.visible = false;
        if (resized) {
          const width = Math.round(opts?.width ?? (opts!.height! * aspect));
          const height = Math.round(opts?.height ?? (opts!.width! / aspect));
          // Exact pixels: the device ratio would otherwise scale the capture.
          renderer.setPixelRatio(1);
          renderer.setSize(width, height, false);
          camera.aspect = width / height;
          camera.updateProjectionMatrix();
        }
        // Render and read back in one call stack: the drawing buffer is still
        // intact, so preserveDrawingBuffer is not needed and an idle loop is fine.
        renderer.render(scene, camera);
        let render: HTMLCanvasElement = renderer.domElement;
        const fontFamily = getComputedStyle(document.body).fontFamily;
        if (opts?.dimensions && !inside && !live.current.inside && !live.current.exploded) {
          // Copy the frame out while the drawing buffer is intact, then draw on the copy.
          const copy = document.createElement("canvas");
          copy.width = render.width;
          copy.height = render.height;
          const ctx = copy.getContext("2d");
          if (ctx) {
            ctx.drawImage(render, 0, 0);
            // Sized for the spec sheet, where the capture prints about 85 mm wide.
            drawDimensionLines(ctx, dimensionLines(camera, s.size, live.current.dimensions, copy), copy.width / 750, fontFamily);
            render = copy;
          }
        }
        if (!branded) return render.toDataURL("image/png");
        return brandedSnapshot(render, {
          background: SNAPSHOT_BACKGROUND,
          locale: snapshotLocale.current === "ar" ? "ar" : "en",
          fontFamily,
        });
      } catch {
        return null;
      } finally {
        camera.position.copy(pose.position);
        camera.quaternion.copy(pose.quaternion);
        camera.fov = pose.fov;
        camera.updateProjectionMatrix();
        renderer.setClearColor(clearColor, clearAlpha);
        if (resized) {
          renderer.setPixelRatio(ratio);
          renderer.setSize(size.x, size.y, false);
          camera.aspect = aspect;
          camera.updateProjectionMatrix();
        }
        // Redraw the live view (restores x-ray and the transparent backdrop).
        s.requestRender();
      }
    },
  }), []);

  /* ---------------------------------------------------------------- studio */
  useEffect(() => {
    const container = host.current;
    if (!container) return;
    let renderer: THREE.WebGLRenderer;
    const dpr = window.devicePixelRatio || 1;
    // Phones (touch-first): 1.5× device pixels at most, with MSAA on, holds 50–60 fps on a
    // mid-range Android GPU and looks sharper than 1.75× without antialiasing did.
    const touch = window.matchMedia("(pointer: coarse)").matches;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: touch || dpr < 2,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      // WebGL capability can only be checked against the mounted DOM.
      setFailed(true);
      return;
    }
    renderer.setPixelRatio(Math.min(dpr, touch ? 1.5 : 1.75));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.domElement.style.display = "block";
    // The main 3D view (the dissolve canvas below sits over it, aria-hidden); e2e targets it by this id.
    renderer.domElement.setAttribute("data-testid", "cabin-studio-canvas");
    container.appendChild(renderer.domElement);
    // Smooth finish changes: the previous frame is copied here and dissolved over the new one.
    const fade = document.createElement("canvas");
    fade.setAttribute("aria-hidden", "true");
    Object.assign(fade.style, { position: "absolute", inset: "0", width: "100%", height: "100%", pointerEvents: "none", opacity: "0" });
    if (getComputedStyle(container).position === "static") container.style.position = "relative";
    container.appendChild(fade);
    fadeLayer.current = fade;

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const environment = pmrem.fromScene(room, 0.04);
    scene.environment = environment.texture;
    room.dispose();
    pmrem.dispose();
    const ambient = new THREE.HemisphereLight(0xffffff, 0x70767c, 0.7);
    scene.add(ambient);
    const sun = new THREE.DirectionalLight(0xffffff, 1.1);
    sun.position.set(2.5, 5, 4);
    scene.add(sun);
    const interiorLight = new THREE.PointLight(0xfff1d6, 1.2, 4, 1.6);
    scene.add(interiorLight);

    // A soft contact shadow grounds the cabin for the price of one quad.
    const shadowCanvas = document.createElement("canvas");
    shadowCanvas.width = shadowCanvas.height = 128;
    const ctx = shadowCanvas.getContext("2d");
    if (ctx) {
      const gradient = ctx.createRadialGradient(64, 64, 8, 64, 64, 64);
      gradient.addColorStop(0, "rgba(15,23,42,0.45)");
      gradient.addColorStop(1, "rgba(15,23,42,0)");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 128, 128);
    }
    const shadowTexture = new THREE.CanvasTexture(shadowCanvas);
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.renderOrder = -1;
    scene.add(shadow);

    const camera = new THREE.PerspectiveCamera(40, 1, 0.02, 60);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.dampingFactor = 0.12;
    controls.rotateSpeed = 0.8;

    const cabin = new THREE.Group();
    scene.add(cabin);
    const parts = new Map<string, { group: THREE.Group }>();
    for (const name of ["FLOOR", "CEILING", ...WALLS]) {
      const group = new THREE.Group();
      group.name = name;
      cabin.add(group);
      parts.set(name, { group });
    }

    const outline = new THREE.Box3Helper(new THREE.Box3(), new THREE.Color(SELECT_TINT));
    const outlineMaterial = outline.material as THREE.LineBasicMaterial;
    outlineMaterial.depthTest = false;
    outlineMaterial.transparent = true;
    outlineMaterial.opacity = 0.95;
    outline.renderOrder = 10;
    outline.visible = false;
    scene.add(outline);

    const ghost = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({ color: "#22c55e", transparent: true, opacity: 0.35, depthWrite: false }),
    );
    ghost.visible = false;
    scene.add(ghost);

    const materials = new Map<string, THREE.MeshStandardMaterial>();
    const material: Studio["material"] = (key, make) => {
      let m = materials.get(key);
      if (!m) {
        m = make();
        materials.set(key, m);
      }
      return m;
    };

    const size = { w: 1, d: 1, h: 1 };
    // yaw 0 faces -z: from the door, down the length of the cabin.
    const look = { yaw: 0, pitch: -0.06 };
    const applyLook = () => {
      camera.rotation.order = "YXZ";
      camera.rotation.set(look.pitch, look.yaw, 0);
    };
    const target = new THREE.Vector3();
    // Standing inside, every wall is wanted: nothing fades.
    const applyXray = () =>
      fadeFacingWalls(parts, camera, target, live.current.xray && !live.current.inside && !ext.takeover);

    let frame = 0;
    let disposed = false;
    /** The part under a desktop pointer (hover tint), or null. */
    let hoverKey: string | null = null;
    const ext = createStudioExt();
    const draw = () => {
      frame = 0;
      if (disposed || ext.suspended) return;
      // update() repositions the camera from its own state even when disabled,
      // which would undo the look-around, so inside mode (and an immersive
      // mode holding the camera) skips it.
      const moving = live.current.inside || ext.takeover ? false : controls.update();
      applyXray();
      // Hover tints the part under the mouse; the part being edited gets an outline,
      // so its true finish stays readable while the customer picks one.
      applyHighlight(cabin, { selected: null, hover: live.current.addMode ? null : hoverKey }, material);
      outlinePart(cabin, outline, live.current.highlight);
      ext.beforeRender.forEach((hook) => hook());
      renderer.render(scene, camera);
      if (moving) requestRender();
    };
    const requestRender = () => {
      if (!frame && !disposed) frame = requestAnimationFrame(draw);
    };
    controls.addEventListener("change", requestRender);

    const fit = (keepDirection: boolean) => {
      const { w, d, h } = size;
      if (ext.takeover) {
        // Walk-in or a photo owns the camera; it re-fits when it lets go.
        requestRender();
        return;
      }
      if (live.current.inside) {
        // A cabin is barely wider than a person: orbiting a point inside it only
        // presses the camera into a wall, so inside means standing still and
        // turning your head. Eye by the door, looking down the cabin.
        controls.enabled = false;
        look.yaw = 0;
        look.pitch = -0.05;
        // Wide angle, standing against the door wall: a real cabin is too tight
        // to see the floor, handrail and ceiling together at a normal lens.
        camera.fov = 85;
        camera.updateProjectionMatrix();
        camera.position.set(0, Math.min(1.4, h * 0.6), Math.max(0.1, d / 2 - 0.1));
        target.set(0, h / 2, 0);
        applyLook();
        requestRender();
        return;
      }
      controls.enabled = true;
      const spread = live.current.exploded ? EXPLODE * 2 : 0;
      target.set(0, h / 2, 0);
      const radius = 0.5 * Math.hypot(w + spread + 0.2, h + spread, d + spread + 0.2);
      camera.fov = 38;
      camera.updateProjectionMatrix();
      // Default: a slight 3/4 view from the door side, a little above eye height,
      // so the floor, two walls and the ceiling light read at once.
      const direction = keepDirection
        ? camera.position.clone().sub(controls.target).normalize()
        : new THREE.Vector3(-0.45, 0.32, 1).normalize();
      if (!Number.isFinite(direction.x) || direction.lengthSq() === 0)
        direction.set(-0.45, 0.32, 1).normalize();
      // Fit the cabin's own box (not its bounding sphere) inside what the floating
      // controls leave free, so it shows whole and as large as it can.
      const half = (v: number) => v / 2 + spread / 2 + 0.06;
      const { width: cw, height: ch } = renderer.domElement.getBoundingClientRect();
      const framed = fitCamera({
        points: boxCorners([-half(w), -spread * 0.3, -half(d)], [half(w), h + spread * 0.55 + 0.03, half(d)]),
        target: [0, h / 2, 0],
        direction: [direction.x, direction.y, direction.z],
        fovDeg: camera.fov,
        width: cw || container.clientWidth,
        height: ch || container.clientHeight,
        insets: live.current.frameInsets,
        padding: live.current.compact ? 0.05 : 0.08,
      });
      // v2: the lobby slice outside the entrance is wider than the car — step back to show it whole.
      const distance = framed.distance * (live.current.landing ? 1.4 : 1);
      target.set(...framed.target);
      controls.minDistance = Math.max(0.8, radius * 0.6);
      controls.maxDistance = Math.max(distance * 2.2, radius * 3);
      controls.minPolarAngle = 0.12 * Math.PI;
      controls.maxPolarAngle = 0.58 * Math.PI;
      controls.target.copy(target);
      camera.position.copy(target).addScaledVector(direction, distance);
      controls.update();
      requestRender();
    };

    studio.current = {
      renderer, scene, camera, controls, cabin, parts, ghost, shadow, interiorLight, ambient, outline,
      material, requestRender, fit, size, ext,
    };
    // --- immersive extensions: publish the studio, dress every build ---
    const bridgeApi = {
      renderer, scene, camera, controls, cabin, parts, size, interiorLight, shadow, requestRender, fit, ext,
      view: () => ({ exploded: live.current.exploded, inside: live.current.inside, xray: live.current.xray }),
      assemble: () => {
        setExploded(false);
        setInside(false);
      },
      design: () => builtDesign.current,
      realism: () => realism,
      background: SNAPSHOT_BACKGROUND,
    };
    const realism = installRealism(bridgeApi);
    const detachBridge = attachStudio(bridgeApi);
    // --- end immersive extensions ---

    let lastSize = "";
    const resize = new ResizeObserver(() => {
      const width = container.clientWidth,
        height = container.clientHeight;
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      const key = `${width}x${height}`;
      if (key !== lastSize) {
        fit(lastSize !== "");
        lastSize = key;
      }
      requestRender();
    });
    resize.observe(container);

    /* Pointer: click a wall to add a door, click a door to select it. */
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let down: { x: number; y: number } | null = null;
    const hit = (event: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.set(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster
        .intersectObject(cabin, true)
        .filter((i) => {
          const data = i.object.userData;
          if (!i.object.visible) return false;
          // Placing a door only cares about walls; a plain click can pick any surface.
          return !!(data.wall || data.doorId || (!live.current.addMode && data.surface));
        });
      // A see-through wall (and the panel on it) should not swallow a tap aimed
      // past it. Doors always win, faded or not: their frame is what the user
      // aims at. Floor and ceiling never fade, so they are always solid targets.
      const faded = (i: THREE.Intersection) => {
        const data = i.object.userData;
        if (data.surface === "FLOOR" || data.surface === "CEILING") return false;
        return (i.object as THREE.Mesh).material === data.faded;
      };
      return hits.find((i) => i.object.userData.doorId || !faded(i)) ?? hits[0];
    };
    /** A wall hit as a door slot: where the new door would land, or null when that wall is full. */
    const slotAt = (intersection: THREE.Intersection) => {
      const wall = intersection.object.userData.wall as WallId | undefined;
      if (!wall) return null;
      const { dimensions, doors } = live.current;
      const wallFrame = parts.get(wall)!.group.userData.frame as THREE.Group;
      const local = wallFrame.worldToLocal(intersection.point.clone());
      const length = wallLengthMm(wall, dimensions);
      const along = Math.min(Math.max(local.x * 1000, 0), length);
      const centre = parts.get(wall)!.group.userData.flip ? length - along : along;
      const slot = findDoorSlot(wall, centre, DEFAULT_DOOR_WIDTH, doors, dimensions);
      return { wall, slot, centre };
    };
    /** Hover: one raycast per animation frame at most, for a mouse that isn't dragging. */
    let hoverEvent: PointerEvent | null = null;
    let hoverFrame = 0;
    const setHover = (key: string | null) => {
      if (key === hoverKey) return;
      hoverKey = key;
      canvas.style.cursor = live.current.addMode ? "copy" : key ? (live.current.draggable && key === live.current.highlight && isDraggable(key) ? "ew-resize" : "pointer") : "grab";
      requestRender();
    };
    const trackHover = (event: PointerEvent) => {
      if (!live.current.hover || event.pointerType !== "mouse" || event.buttons !== 0 || turning) {
        setHover(null);
        return;
      }
      hoverEvent = event;
      if (hoverFrame) return;
      hoverFrame = requestAnimationFrame(() => {
        hoverFrame = 0;
        if (disposed || !hoverEvent) return;
        const found = hit(hoverEvent);
        setHover(found ? meshKey(found.object.userData) : null);
      });
    };
    const onMove = (event: PointerEvent) => {
      if (!live.current.addMode) {
        trackHover(event);
        if (ghost.visible) {
          ghost.visible = false;
          requestRender();
        }
        return;
      }
      const found = hit(event);
      const place = found && slotAt(found);
      if (!place) {
        ghost.visible = false;
        requestRender();
        return;
      }
      const { wall, slot, centre } = place;
      const { dimensions } = live.current;
      const wallFrame = parts.get(wall)!.group.userData.frame as THREE.Group;
      const length = wallLengthMm(wall, dimensions);
      const width = (slot?.widthMm ?? DEFAULT_DOOR_WIDTH) / 1000;
      const doorH =
        Math.min(useCabinDesignStore.getState().profile().defaults.doorHeightMm, dimensions.heightMm - 50) / 1000;
      const start = slot ? slot.offsetMm : centre - DEFAULT_DOOR_WIDTH / 2;
      const localStart = parts.get(wall)!.group.userData.flip ? length - start - width * 1000 : start;
      ghost.scale.set(width, doorH, WALL_T + 0.03);
      ghost.position.copy(
        wallFrame.localToWorld(new THREE.Vector3(localStart / 1000 + width / 2, doorH / 2, WALL_T / 2)),
      );
      ghost.rotation.y = wallFrame.rotation.y;
      (ghost.material as THREE.MeshBasicMaterial).color.set(slot ? "#22c55e" : "#ef4444");
      ghost.visible = true;
      requestRender();
    };
    let turning: { x: number; y: number } | null = null;

    /* Dragging the selected part along its wall. One undo step, made when it first moves. */
    interface Grab {
      key: string;
      index: number;
      wall: WallId;
      /** From the part's start to the finger, so it does not jump under it. */
      hold: number;
      moved: boolean;
      controls: boolean;
    }
    let grab: Grab | null = null;
    let grabEvent: PointerEvent | null = null;
    let grabFrame = 0;
    const inCanvas = (event: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    };
    /** Millimetres along `wall` (as the plan counts them) under the pointer, on the wall's inside face. */
    const alongAt = (event: PointerEvent, wall: WallId): number | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
      const { frame: wallFrame, flip } = parts.get(wall)!.group.userData as { frame: THREE.Group; flip: boolean };
      wallFrame.updateWorldMatrix(true, false);
      const ray = raycaster.ray.clone().applyMatrix4(wallFrame.matrixWorld.clone().invert());
      if (Math.abs(ray.direction.z) < 1e-4) return null;
      const distance = -ray.origin.z / ray.direction.z;
      if (distance <= 0) return null;
      const x = (ray.origin.x + ray.direction.x * distance) * 1000;
      return flip ? wallLengthMm(wall, live.current.dimensions) - x : x;
    };
    /** The wall a mesh hangs on. */
    const wallOf = (object: THREE.Object3D | null): WallId | null => {
      for (let o = object; o; o = o.parent) for (const wall of WALLS) if (parts.get(wall)?.group === o) return wall;
      return null;
    };
    const fixturesOf = (key: string) => {
      const drawn = useCabinDesignStore.getState().drawnLayout();
      return key === "MIRROR" ? mirrorsOf(drawn) : key === "FEATURE_PANEL" ? featurePanelsOf(drawn) : [];
    };
    /** Which of several mirrors or panels a hit is on. */
    const indexOf = (key: string, found: THREE.Intersection | undefined, event: PointerEvent): number => {
      const wall = found && meshKey(found.object.userData) === key ? wallOf(found.object) : null;
      const along = wall && alongAt(event, wall);
      return wall && along !== null ? Math.max(0, grabbedIndex(fixturesOf(key), wall, along as number)) : 0;
    };
    const partOf = (key: string, index: number): { wall: WallId; offsetMm: number; widthMm: number } | null => {
      const s = useCabinDesignStore.getState();
      if (key.startsWith("DOOR:")) return s.doors.find((d) => d.id === key.slice(5)) ?? null;
      if (key === "COP") return s.cop && { ...s.cop, widthMm: COP_WIDTH_MM };
      return fixturesOf(key)[index] ?? null;
    };
    const startGrab = (event: PointerEvent): boolean => {
      const { draggable, highlight, addMode, exploded } = live.current;
      if (!draggable || addMode || exploded || ext.takeover || !highlight || !isDraggable(highlight) || !event.isPrimary || event.button !== 0) return false;
      const { x, y } = inCanvas(event);
      const found = hit(event);
      if (live.current.partAt?.(x, y) !== highlight && (!found || meshKey(found.object.userData) !== highlight)) return false;
      const index = indexOf(highlight, found, event);
      const part = partOf(highlight, index);
      const along = part && alongAt(event, part.wall);
      if (!part || along === null) return false;
      grab = { key: highlight, index, wall: part.wall, hold: along - part.offsetMm, moved: false, controls: controls.enabled };
      controls.enabled = false;
      canvas.setPointerCapture(event.pointerId);
      return true;
    };
    const dragGrab = () => {
      grabFrame = 0;
      if (!grab || !grabEvent || disposed) return;
      const part = partOf(grab.key, grab.index);
      const along = alongAt(grabEvent, grab.wall);
      if (!part || along === null) return;
      const length = wallLengthMm(grab.wall, live.current.dimensions);
      const next = dragOffset(along - grab.hold, part.widthMm, length);
      const s = useCabinDesignStore.getState();
      if (next !== part.offsetMm) {
        if (!grab.moved) s.checkpoint();
        grab.moved = true;
        if (grab.key.startsWith("DOOR:")) s.moveDoor(grab.key.slice(5), next);
        else if (grab.key === "COP") s.moveCop(next);
        else if (grab.key === "MIRROR") s.updateMirror(grab.index, { offsetMm: next }, { checkpoint: false });
        else s.updateFeaturePanel(grab.index, { offsetMm: next }, { checkpoint: false });
      }
      const now = partOf(grab.key, grab.index);
      if (!now) return;
      const after = length - now.offsetMm - now.widthMm;
      setReadout({ ...inCanvas(grabEvent), edgeMm: Math.abs(now.offsetMm - after) <= 1 ? null : Math.round(Math.min(now.offsetMm, after)) });
    };
    const endGrab = () => {
      if (!grab) return;
      controls.enabled = grab.controls;
      grab = null;
      grabEvent = null;
      setReadout(null);
    };
    const onDown = (event: PointerEvent) => {
      down = { x: event.clientX, y: event.clientY };
      // A second finger is a pinch: let go of the part.
      if (grab) endGrab();
      if (startGrab(event)) return;
      if (live.current.inside && !live.current.addMode) {
        turning = { x: event.clientX, y: event.clientY };
        canvas.setPointerCapture(event.pointerId);
      }
    };
    const onTurn = (event: PointerEvent) => {
      if (grab) {
        // The first few pixels are still a tap.
        if (!grab.moved && down && Math.hypot(event.clientX - down.x, event.clientY - down.y) <= 6) return;
        grabEvent = event;
        if (!grabFrame) grabFrame = requestAnimationFrame(dragGrab);
        return;
      }
      if (!turning) return;
      look.yaw -= (event.clientX - turning.x) * 0.005;
      look.pitch = Math.min(
        Math.max(look.pitch - (event.clientY - turning.y) * 0.005, -1.15),
        1.15,
      );
      turning = { x: event.clientX, y: event.clientY };
      applyLook();
      requestRender();
    };
    const onZoom = (event: WheelEvent) => {
      if (!live.current.inside) return;
      event.preventDefault();
      camera.fov = Math.min(Math.max(camera.fov + Math.sign(event.deltaY) * 3, 45), 95);
      camera.updateProjectionMatrix();
      requestRender();
    };
    const onUp = (event: PointerEvent) => {
      turning = null;
      endGrab();
      if (!down || Math.hypot(event.clientX - down.x, event.clientY - down.y) > 6) {
        down = null;
        return;
      }
      down = null;
      const found = hit(event);
      if (live.current.addMode) {
        const place = found && slotAt(found);
        if (place?.slot) {
          live.current.onPlaceDoor?.(place.wall, place.slot.offsetMm + place.slot.widthMm / 2 - DEFAULT_DOOR_WIDTH / 2);
          ghost.visible = false;
        }
        return;
      }
      const at = inCanvas(event);
      const key = live.current.partAt?.(at.x, at.y) ?? (found ? meshKey(found.object.userData) : null);
      const target = key ? selectionOfKey(key) : null;
      live.current.selectDoor(target?.kind === "door" ? target.id : null);
      if (!key || !target) return live.current.onMiss?.();
      if (target.kind === "surface" && (key === "MIRROR" || key === "FEATURE_PANEL")) target.index = indexOf(key, found, event);
      live.current.onSelect?.(target, at);
    };
    const onLeave = () => {
      setHover(null);
      if (ghost.visible) {
        ghost.visible = false;
        requestRender();
      }
    };
    const canvas = renderer.domElement;
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointermove", onTurn);
    canvas.addEventListener("wheel", onZoom, { passive: false });
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointerleave", onLeave);
    canvas.addEventListener("pointercancel", endGrab);
    const lost = (event: Event) => {
      event.preventDefault();
      setFailed(true);
    };
    canvas.addEventListener("webglcontextlost", lost);

    return () => {
      disposed = true;
      // --- immersive extensions ---
      detachBridge();
      realism.dispose();
      releaseSurfaceTextures();
      // --- end immersive extensions ---
      cancelAnimationFrame(frame);
      cancelAnimationFrame(hoverFrame);
      resize.disconnect();
      controls.dispose();
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointermove", onTurn);
      canvas.removeEventListener("wheel", onZoom);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("pointercancel", endGrab);
      cancelAnimationFrame(grabFrame);
      canvas.removeEventListener("webglcontextlost", lost);
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) obj.geometry.dispose();
      });
      materials.forEach((m) => m.dispose());
      (ghost.material as THREE.Material).dispose();
      outline.geometry.dispose();
      outlineMaterial.dispose();
      (shadow.material as THREE.Material).dispose();
      shadowTexture.dispose();
      // Frees this context's GPU copy; the cached image is re-uploaded on the next mount.
      textureCache.forEach((t) => t.dispose());
      environment.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      fade.remove();
      fadeLayer.current = null;
      studio.current = null;
    };
  }, []);

  /* ---------------------------------------------------------- cabin build */
  const lastDims = useRef("");
  /** What the last build was given, to tell a finish change (dissolve) from a shape change (instant). */
  const lastShape = useRef<{ dimensions: Dimensions; doors: DoorPlacement[]; inside: boolean } | null>(null);
  useEffect(() => {
    const s = studio.current;
    if (!s) return;
    const shape = lastShape.current;
    // Only a change of finishes, lighting or fixtures dissolves; dragging a size or a door stays live.
    if (shape && shape.dimensions === dimensions && shape.doors === doors && shape.inside === inside && !s.ext.takeover && !s.ext.suspended)
      dissolveFrom(s, fadeLayer.current);
    lastShape.current = { dimensions, doors, inside };
    buildCabin(s, dimensions, doors, catalog, selections, selectedDoorId, cop, elevatorType, layout, landing && !inside);
    // --- immersive extensions: realism pass and anything else dressing the build ---
    builtDesign.current = { dimensions, doors, elevatorType, layout };
    s.ext.afterBuild.forEach((hook) => hook(builtDesign.current!));
    // --- end immersive extensions ---
    const key = `${dimensions.widthMm}x${dimensions.depthMm}x${dimensions.heightMm}`;
    if (key !== lastDims.current) {
      s.fit(lastDims.current !== "");
      lastDims.current = key;
    }
    s.requestRender();
  }, [dimensions, doors, catalog, selections, selectedDoorId, cop, elevatorType, layout, landing, inside]);

  /* ── v2: opening the Landing tool turns the camera to face the entrance from the lobby ── */
  const landingShown = useRef(false);
  useEffect(() => {
    const s = studio.current;
    const wall = doors[0]?.wall;
    live.current.landing = landing;
    if (!s || inside) return;
    if (!landing || !wall) {
      // Leaving the Landing tool: back to the car's own framing, same direction.
      if (landingShown.current) s.fit(true);
      landingShown.current = false;
      return;
    }
    landingShown.current = true;
    const out = OUTWARD[wall];
    s.camera.position.copy(s.controls.target).add(new THREE.Vector3(out.x * 5 + out.z * 1.2, 0.9, out.z * 5 - out.x * 1.2));
    // fit() steps back further while the landing shows.
    s.fit(true);
    // Only when the tool opens: later door edits keep whatever view the customer turned to.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [landing, inside]);

  /* ------------------------------------------------------ exploded view */
  useEffect(() => {
    const s = studio.current;
    if (!s) return;
    const { h } = s.size;
    const goal = (name: string) => {
      if (!exploded) return new THREE.Vector3();
      if (name === "FLOOR") return new THREE.Vector3(0, -EXPLODE * 0.6, 0);
      if (name === "CEILING") return new THREE.Vector3(0, EXPLODE + h * 0.05, 0);
      return OUTWARD[name as WallId].clone().multiplyScalar(EXPLODE);
    };
    const from = [...s.parts].map(([name, p]) => [p, p.group.position.clone(), goal(name)] as const);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const started = performance.now();
    let raf = 0;
    const step = () => {
      const t = reduced ? 1 : Math.min((performance.now() - started) / 420, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      for (const [part, start, end] of from) part.group.position.lerpVectors(start, end, eased);
      s.requestRender();
      if (t < 1) raf = requestAnimationFrame(step);
    };
    step();
    s.fit(true);
    return () => cancelAnimationFrame(raf);
  }, [exploded]);

  /* ── the host's floating controls moved (sheet snap, rotation): frame the cabin again ── */
  const insetKey = `${frameInsets.top}|${frameInsets.bottom}|${frameInsets.left}|${frameInsets.right}`;
  const lastInsets = useRef(insetKey);
  useEffect(() => {
    if (lastInsets.current === insetKey) return;
    lastInsets.current = insetKey;
    studio.current?.fit(true);
  }, [insetKey]);

  /* ---------------------------------------------- inside / x-ray / cursor */
  useEffect(() => {
    studio.current?.fit(false);
  }, [inside]);
  useEffect(() => {
    studio.current?.requestRender();
  }, [xray, highlight]);
  useEffect(() => {
    const s = studio.current;
    if (!s) return;
    s.renderer.domElement.style.cursor = addMode ? "copy" : "grab";
    if (!addMode && s.ghost.visible) {
      s.ghost.visible = false;
      s.requestRender();
    }
  }, [addMode]);

  // Compact (the studio): mirror the camera toggles for the phone toolbar while the view is up.
  useEffect(() => {
    if (!compact || failed) return;
    publishViewControls({
      inside,
      xray,
      exploded,
      setInside: (on) => {
        if (on) setExploded(false);
        setInside(on);
      },
      toggleXray: () => setXray((v) => !v),
      toggleExploded: () => {
        setInside(false);
        setExploded((v) => !v);
      },
      reset: () => studio.current?.fit(false),
    });
    return () => publishViewControls(null);
  }, [compact, failed, inside, xray, exploded]);

  const toggle = (on: boolean) =>
    compact
      ? cn(
          "inline-flex size-8 items-center justify-center rounded-full transition-colors disabled:opacity-40",
          on ? "bg-electric text-electric-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
        )
      : cn(
          "inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors",
          on ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-white/70",
        );
  /** A camera button's text: visible in the full toolbar, screen-reader only in the compact pill. */
  const label = (text: string) => (compact ? <span className="sr-only">{text}</span> : text);
  const exploreLabel = exploded ? L("تجميع الكابينة", "Assemble cabin") : L("عرض الأجزاء", "Explore parts");

  const toolbar = (
    <div
      className={
        compact
          ? cn(
              "absolute inset-x-0 bottom-3 mx-auto flex w-fit items-center gap-0.5 rounded-full border border-border bg-card/90 p-1 shadow-sm backdrop-blur",
              toolbarClassName,
            )
          : "flex flex-wrap items-center gap-1 rounded-lg bg-white/50 p-1 backdrop-blur"
      }
    >
      <button
        type="button"
        className={toggle(!inside)}
        aria-pressed={!inside}
        title={compact ? L("من الخارج", "Outside") : undefined}
        onClick={() => setInside(false)}
      >
        <Home className="size-3.5" />
        {label(L("من الخارج", "Outside"))}
      </button>
      <button
        type="button"
        className={toggle(inside)}
        aria-pressed={inside}
        title={compact ? L("من الداخل", "Inside") : undefined}
        onClick={() => {
          setExploded(false);
          setInside(true);
        }}
      >
        <Eye className="size-3.5" />
        {label(L("من الداخل", "Inside"))}
      </button>
      <span className={cn("mx-0.5 h-5 w-px", compact ? "bg-border" : "bg-slate-300")} aria-hidden />
      <button
        type="button"
        className={toggle(xray)}
        aria-pressed={xray}
        disabled={inside}
        title={compact ? L("جدران شفافة", "See-through") : undefined}
        onClick={() => setXray((v) => !v)}
      >
        <ScanEye className="size-3.5" />
        {label(L("جدران شفافة", "See-through"))}
      </button>
      <button
        type="button"
        className={toggle(exploded)}
        aria-pressed={exploded}
        title={compact ? exploreLabel : undefined}
        onClick={() => {
          setInside(false);
          setExploded((v) => !v);
        }}
      >
        <Layers className="size-3.5" />
        {label(exploreLabel)}
      </button>
      <button
        type="button"
        className={toggle(false)}
        title={compact ? L("إعادة العرض", "Reset view") : undefined}
        onClick={() => studio.current?.fit(false)}
      >
        <RotateCcw className="size-3.5" />
        {label(L("إعادة العرض", "Reset view"))}
      </button>
    </div>
  );

  return (
    <div
      className={cn(
        compact
          ? "relative flex min-h-0 flex-col overflow-hidden bg-muted text-foreground"
          : "overflow-hidden rounded-2xl border border-border bg-gradient-to-b from-slate-100 to-stone-200 text-slate-900",
        className,
      )}
    >
      {!compact && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 pt-3 sm:px-4">
          <span className="text-xs font-semibold uppercase tracking-widest">
            {L("استوديو مونترا", "Montra Studio")} · 3D
          </span>
          {toolbar}
        </div>
      )}
      {failed ? (
        <p role="status" className={cn("p-12 text-center", compact && "text-muted-foreground")}>
          {L(
            "العرض ثلاثي الأبعاد غير متاح على جهازك. استخدم المسقط الأفقي أو الواجهة.",
            "3D is unavailable on this device. Use the top or front view.",
          )}
        </p>
      ) : (
        <div className={cn("relative", compact && "min-h-0 flex-1")}>
          <div
            ref={host}
            className={cn(
              "w-full min-w-0 touch-none overflow-hidden",
              compact ? "h-full" : "h-[380px] sm:h-[520px]",
            )}
            role="img"
            aria-label={L(
              "معاينة تفاعلية للكابينة ثلاثية الأبعاد",
              "Interactive 3D cabin preview",
            )}
          />
          {addMode && (
            <p
              className={cn(
                "pointer-events-none absolute inset-x-0 top-3 mx-auto w-fit rounded-md px-3 py-1 text-xs font-medium",
                compact ? "bg-foreground/85 text-background" : "bg-slate-900/85 text-white",
                compact && hintClassName,
              )}
            >
              {L(
                "اضغط على أي جدار لإضافة باب هناك",
                "Tap a wall to place a door there",
              )}
            </p>
          )}
          {readout && (
            <p
              role="status"
              style={{ left: readout.x, top: Math.max(8, readout.y - 64) }}
              className="pointer-events-none absolute -translate-x-1/2 whitespace-nowrap rounded-full bg-foreground/90 px-3 py-1.5 text-xs font-semibold tabular-nums text-background"
            >
              {readout.edgeMm === null ? L("في المنتصف", "Centred") : L(`${readout.edgeMm} مم من الحافة`, `${readout.edgeMm} mm from the edge`)}
            </p>
          )}
          {/* immersive extension: walk-in mode has its own controls */}
          {compact && !walkIn && toolbar}
        </div>
      )}
      {!compact && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 pb-3 text-xs text-slate-600">
          <p>
            {inside
              ? L(
                  "اسحب للف حولك · بعجلة الماوس توسّع الرؤية",
                  "Drag to look around · Scroll to widen the view",
                )
              : L(
                  "اسحب للتدوير · قرّب بإصبعين أو بعجلة الماوس · اضغط على باب لتحديده",
                  "Drag to rotate · Pinch or scroll to zoom · Tap a door to select it",
                )}
          </p>
          <p dir="ltr" className="font-medium text-slate-700">
            {dimensions.widthMm} × {dimensions.depthMm} × {dimensions.heightMm} mm
          </p>
        </div>
      )}
    </div>
  );
});

export default Cabin3DView;

/* ============================================================ transitions */

let dissolveTimer = 0;
/**
 * Copies the frame on screen (the old finishes) into `layer` and fades it out
 * over the rebuilt cabin: finish changes blend instead of snapping. Costs one
 * extra render and a 2D copy, only when a finish changes. Skipped under
 * reduced motion.
 */
function dissolveFrom(s: Studio, layer: HTMLCanvasElement | null) {
  if (!layer || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const source = s.renderer.domElement;
  if (!source.width || !source.height || s.renderer.getContext().isContextLost()) return;
  try {
    // Re-render the old scene so the drawing buffer is intact for the copy.
    s.renderer.render(s.scene, s.camera);
    if (layer.width !== source.width || layer.height !== source.height) {
      layer.width = source.width;
      layer.height = source.height;
    }
    const ctx = layer.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, layer.width, layer.height);
    ctx.drawImage(source, 0, 0);
  } catch {
    return;
  }
  layer.style.transition = "none";
  layer.style.opacity = "1";
  window.clearTimeout(dissolveTimer);
  // Two frames: the new cabin paints under the copy first, then the copy dissolves.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      layer.style.transition = "opacity 280ms cubic-bezier(.2,.7,.3,1)";
      layer.style.opacity = "0";
    }),
  );
  dissolveTimer = window.setTimeout(() => {
    layer.style.opacity = "0";
  }, 600);
}

/* ================================================================ builder */

export function buildCabin(
  s: CabinBuildTarget,
  dimensions: Dimensions,
  doors: DoorPlacement[],
  catalog: CabinCatalog | null,
  selections: Record<string, string[]>,
  selectedDoorId: string | null,
  cop: CopPlacement | null,
  elevatorType: ElevatorType,
  layout: CabinLayout,
  showLanding = false,
) {
  const w = dimensions.widthMm / 1000,
    d = dimensions.depthMm / 1000,
    h = dimensions.heightMm / 1000;
  s.size.w = w;
  s.size.d = d;
  s.size.h = h;

  for (const { group } of s.parts.values()) {
    for (const child of [...group.children]) {
      child.traverse((obj) => {
        if (obj instanceof THREE.Mesh) obj.geometry.dispose();
      });
      group.remove(child);
    }
  }

  const pick = (slot: Parameters<typeof pickBySlot>[2]) => pickBySlot(catalog, selections, slot);
  const finish = (option: CabinOption | undefined, tweak?: Partial<THREE.MeshStandardMaterialParameters>) => {
    const look = materialAppearance(option);
    const key = JSON.stringify([look, tweak]);
    return s.material(key, () => {
      // How this finish answers the light: mirror steel crisp, brushed satin, wood matt (lib/cabin/three/finish-response).
      const response = finishResponse(look);
      const m = new THREE.MeshStandardMaterial({
        color: look.color,
        metalness: look.metalness,
        roughness: response.roughness,
        envMapIntensity: response.envMapIntensity,
        ...tweak,
      });
      m.userData.fades = [];
      // Real-world size of one texture repeat; `box` reads it for the UVs.
      if (look.tileMm) m.userData.tileM = look.tileMm / 1000;
      if (look.texture)
        whenTextureReady(look.texture, (texture) => {
          // Binding a texture before it decodes would paint the panel black.
          for (const target of [m, ...(m.userData.fades as THREE.Material[])]) {
            (target as THREE.MeshStandardMaterial).map = texture;
            target.needsUpdate = true;
            // immersive extension: normal + roughness relief from the photo.
            decoratePhoto(target as THREE.MeshStandardMaterial, texture, look.finish, s.requestRender);
          }
          s.requestRender();
        });
      else if (look.procedural) {
        const spec = look.procedural;
        // Generated off the critical path: the flat colour shows until it is ready.
        whenProceduralReady(spec, 512, ({ canvas, generated }) => {
          // Safe after an unmount: the cache outlives the studio and
          // requestRender is a no-op once it is disposed.
          const texture = canvasTexture(`proc:${specHash(spec)}`, canvas, true);
          for (const target of [m, ...(m.userData.fades as THREE.Material[])]) {
            const t = target as THREE.MeshStandardMaterial;
            const faded = t !== m;
            t.map = texture;
            t.color.set("#ffffff");
            t.metalness = tweak?.metalness ?? generated.metalness;
            t.roughness =
              tweak?.roughness ??
              finishResponse({ ...look, metalness: generated.metalness, roughness: generated.roughness }).roughness;
            if (!faded && generated.transparent !== undefined) {
              t.transparent = true;
              t.opacity = generated.transparent;
              t.depthWrite = false;
            }
            t.needsUpdate = true;
            // immersive extension: generated normal + roughness relief at the same tile scale.
            decorateProcedural(t, spec, generated, t.roughness, s.requestRender);
          }
          s.requestRender();
        });
      }
      return m;
    });
  };
  const fadedOf = (solid: THREE.MeshStandardMaterial, opacity = 0.14) =>
    s.material(`faded:${opacity}:${solid.uuid}`, () => {
      const m = solid.clone();
      ((solid.userData.fades as THREE.Material[] | undefined) ?? []).push(m);
      m.userData = {};
      m.transparent = true;
      m.opacity = opacity;
      m.depthWrite = false;
      return m;
    });
  const plain = (key: string, params: THREE.MeshStandardMaterialParameters) =>
    s.material(key, () => new THREE.MeshStandardMaterial(params));

  const box = (
    parent: THREE.Object3D,
    [sx, sy, sz]: [number, number, number],
    [x, y, z]: [number, number, number],
    material: THREE.Material,
    userData: Record<string, unknown> = {},
  ) => {
    const tile = (material.userData.tileM as number | undefined) ?? (material === floor ? 0.9 : TEXTURE_TILE_M);
    const mesh = new THREE.Mesh(worldBox(sx, sy, sz, tile), material);
    mesh.position.set(x, y, z);
    Object.assign(mesh.userData, userData);
    parent.add(mesh);
    return mesh;
  };

  const wallOption = pick("WALL");
  const doorOption = pick("DOOR");
  const ceilingOption = pick("CEILING");
  const wallGroup = groupForSlot(catalog, "WALL");
  /** A wall-finish option by id (per-wall, two-tone, door and skirting finishes). */
  const wallFinish = (id: string | null | undefined) => (id ? wallGroup?.options.find((o) => o.id === id) : undefined);
  const wall = finish(wallOption);
  const floor = finish(pick("FLOOR"));
  const ceiling = finish(ceilingOption);
  const trim = plain("trim", { color: "#b9c1c9", metalness: 0.9, roughness: 0.25 });
  const shell = plain("shell", { color: "#9aa3ab", metalness: 0.4, roughness: 0.6 });
  const glass = doorOption?.code === "GLASS_AUTOMATIC";
  const doorFace = wallFinish(layout.doorFinishOptionId);
  const doorLeaf = glass
    ? plain("glass-leaf", { color: "#c7e3e6", metalness: 0.1, roughness: 0.05, transparent: true, opacity: 0.35, depthWrite: false })
    : finish(doorFace ?? doorOption);
  const jambOption = wallFinish(layout.carDoor?.frameOptionId);
  const frameMaterial = jambOption ? finish(jambOption, { roughness: 0.3 }) : glass ? trim : finish(doorFace ?? doorOption, { roughness: 0.3 });
  const skirtingOption = wallFinish(layout.skirtingOptionId);
  const skirtingMaterial = skirtingOption ? finish(skirtingOption, { roughness: 0.35 }) : trim;
  const glassWall = plain("glass-wall", {
    color: "#d4ebee", metalness: 0.05, roughness: 0.04, transparent: true, opacity: 0.2, depthWrite: false, envMapIntensity: 1.6,
  });
  const selectedFrame = plain("selected-frame", {
    color: "#2f5bd3", emissive: "#2f5bd3", emissiveIntensity: 0.25, metalness: 0.5, roughness: 0.35,
  });
  // Lighting mood: the lit panels take the light's colour, brightness scales their glow.
  const lighting = layout.lighting ?? null;
  const temperature: LightTemperature = lighting?.temperature ?? "NEUTRAL";
  const level = lighting ? lighting.brightness / 80 : 1;
  const [glowColor, glowEmissive] = GLOW_COLOR[temperature];
  const glow = plain(`glow:${temperature}`, { color: glowColor, emissive: glowEmissive, emissiveIntensity: 2.2 });
  glow.emissiveIntensity = 2.2 * Math.min(1.25, Math.max(0.45, level));

  /* ── v2 elements: the kit the builders share, and the finishes they name ── */
  const allOptions = (catalog?.groups ?? []).flatMap((g) => g.options);
  const kit: ElementKit = {
    box,
    finish,
    plain,
    fixture: (mesh, mat, opacity) => {
      mesh.userData.solid = mat;
      mesh.userData.faded = fadedOf(mat, opacity);
      return mesh;
    },
    option: (id) => (id ? allOptions.find((o) => o.id === id) : undefined),
    trim,
    glow,
  };
  const sillOption = kit.option(layout.floor?.sillOptionId);
  const sillMaterial = sillOption ? finish(sillOption, { roughness: 0.3 }) : trim;

  /* floor */
  const floorGroup = s.parts.get("FLOOR")!.group;
  box(floorGroup, [w + WALL_T * 2, FLOOR_T, d + WALL_T * 2], [0, -FLOOR_T / 2, 0], shell);
  box(floorGroup, [w, 0.01, d], [0, 0.005, 0], floor);
  /* ── v2 elements: floor border and pattern ── */
  if (layout.floor && (layout.floor.borderMm > 0 || layout.floor.pattern !== "PLAIN")) {
    const accentOption = kit.option(layout.floor.borderOptionId);
    const accent = accentOption ? finish(accentOption) : plain("floor-accent", { color: "#2b2e33", metalness: 0.1, roughness: 0.4 });
    floorGroup.add(buildFloorInlay(kit, { widthMm: dimensions.widthMm, depthMm: dimensions.depthMm, spec: layout.floor, accent }));
  }
  floorGroup.traverse((obj) => (obj.userData.surface = "FLOOR"));

  /* ceiling — always complete; its design shows on the underside */
  const ceilingGroup = s.parts.get("CEILING")!.group;
  box(ceilingGroup, [w + WALL_T * 2, CEILING_T, d + WALL_T * 2], [0, h + CEILING_T / 2, 0], shell);
  box(ceilingGroup, [w, 0.012, d], [0, h - 0.006, 0], ceiling);
  const underside = h - 0.02;
  const ceilingCode = ceilingOption?.code ?? "";
  // A perforated design: a cut panel hung under the roof, lit (or dark) behind.
  const perforation = materialAppearance(ceilingOption).ceilingPattern;
  const mask = perforation ? ceilingMaskCanvas(perforation.id, 512) : null;
  if (perforation && mask) {
    const pw = w * 0.9;
    const pd = d * 0.9;
    const alpha = canvasTexture(`mask:${perforation.id}`, mask, false);
    alpha.wrapS = alpha.wrapT = THREE.ClampToEdgeWrapping;
    const panelMat = s.material(`perforated:${perforation.id}:${ceiling.uuid}`, () => {
      const m = ceiling.clone();
      m.userData = {};
      m.alphaMap = alpha;
      m.alphaTest = 0.5;
      m.side = THREE.DoubleSide;
      return m;
    });
    const behind = perforation.lit
      ? glow
      : plain("ceiling-void", { color: "#1d2024", metalness: 0, roughness: 1 });
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(pw, pd), panelMat);
    panel.rotation.x = Math.PI / 2; // faces down into the car
    panel.position.set(0, h - 0.03, 0);
    ceilingGroup.add(panel);
    const light = new THREE.Mesh(new THREE.PlaneGeometry(pw * 0.98, pd * 0.98), behind);
    light.rotation.x = Math.PI / 2;
    light.position.set(0, h - 0.018, 0);
    ceilingGroup.add(light);
  }
  const lightCode = pick("LIGHTING")?.code ?? "";
  /* ── v2: a chosen light layout replaces the ceiling option's own lights ── */
  const v2Lights = layout.ceiling?.lights ?? null;
  if (ceilingCode === "WOODEN_SLAT")
    for (let i = 0, n = Math.max(5, Math.round(w / 0.16)); i < n; i++)
      box(ceilingGroup, [(w / n) * 0.6, 0.03, d * 0.92], [-w / 2 + (w / n) * (i + 0.5), h - 0.027, 0], ceiling);
  if (!v2Lights && ceilingCode === "BACKLIT_ACRYLIC")
    box(ceilingGroup, [w * 0.8, 0.012, d * 0.8], [0, underside, 0], glow);
  if (!v2Lights && /FRAME|STRIP/.test(`${ceilingCode} ${lightCode}`)) {
    for (const sign of [-1, 1]) {
      box(ceilingGroup, [w * 0.86, 0.012, 0.03], [0, underside, (sign * d * 0.43)], glow);
      box(ceilingGroup, [0.03, 0.012, d * 0.86], [(sign * w * 0.43), underside, 0], glow);
    }
  }
  if (!v2Lights && /SPOT/.test(`${ceilingCode} ${lightCode}`)) {
    const geometry = new THREE.CylinderGeometry(0.04, 0.04, 0.012, 20);
    const cols = w > 1.2 ? 3 : 2,
      rows = d > 1.2 ? 3 : 2;
    for (let c = 0; c < cols; c++)
      for (let r = 0; r < rows; r++) {
        const spot = new THREE.Mesh(c + r === 0 ? geometry : geometry.clone(), glow);
        spot.position.set(-w / 2 + (w / cols) * (c + 0.5), underside, -d / 2 + (d / rows) * (r + 0.5));
        ceilingGroup.add(spot);
      }
  }
  // Cove: a hidden LED strip all round the ceiling edge, washing the top of the walls.
  if (lighting?.cove) {
    const inset = 0.035;
    const y = h - 0.03;
    for (const sign of [-1, 1]) {
      box(ceilingGroup, [w - inset * 2, 0.012, 0.02], [0, y, sign * (d / 2 - inset)], glow);
      box(ceilingGroup, [0.02, 0.012, d - inset * 2], [sign * (w / 2 - inset), y, 0], glow);
    }
  }
  /* ── v2 elements: light layout, perimeter frame, suspended ceiling ── */
  if (v2Lights) ceilingGroup.add(buildCeilingLights(kit, { w, d, y: underside, lights: v2Lights }));
  const frameOption = wallFinish(layout.ceiling?.frameOptionId);
  if (frameOption) ceilingGroup.add(buildCeilingFrame(kit, { w, d, y: h - 0.014, material: finish(frameOption, { roughness: 0.3 }) }));
  const drop = (layout.ceiling?.dropMm ?? 0) / 1000;
  // Everything under the roof (child 0) hangs `drop` lower.
  dropCeiling(ceilingGroup, 1, drop);
  ceilingGroup.traverse((obj) => (obj.userData.surface = "CEILING"));
  const lit = !!v2Lights || !!perforation?.lit || /SPOT|FRAME|STRIP|BACKLIT/.test(`${ceilingCode} ${lightCode}`);
  s.interiorLight.position.set(0, h - 0.15 - drop, 0);
  s.interiorLight.intensity = (lit ? 4 : 2) * level + (lighting?.cove ? 1.2 * level : 0);
  s.interiorLight.distance = Math.max(w, d, h) * 1.6;
  s.interiorLight.color.set(lighting ? LIGHT_COLOR[temperature] : "#fff1d6");
  // The ambient leans toward the light's colour, so the whole car reads warm or cool.
  if (s.ambient) {
    s.ambient.color.set("#ffffff");
    if (lighting) s.ambient.color.lerp(new THREE.Color(LIGHT_COLOR[temperature]), 0.6);
    s.ambient.intensity = 0.7 * (lighting ? 0.75 + 0.25 * level : 1);
  }
  /** The cove's soft wash down the top of each wall (additive, so only light is added). */
  const wash = lighting?.cove ? coveWash(plain, temperature, glowEmissive, level) : null;

  /* walls — with real openings where the doors are */
  const leaves = cabinCarriesDoorLeaves(elevatorType);
  for (const wallId of WALLS) {
    const length = wallLengthMm(wallId, dimensions) / 1000;
    const frame = wallFrame(wallId, w, d);
    const group = s.parts.get(wallId)!.group;
    const holder = new THREE.Group();
    holder.position.copy(frame.position);
    holder.rotation.y = frame.rotation;
    group.add(holder);
    // The wall frame lives on the part group so pointer math can find it.
    group.userData.flip = frame.flip;
    group.userData.frame = holder;

    const solid = (mesh: THREE.Mesh) => {
      mesh.userData.solid = mesh.material;
      mesh.userData.faded = fadedOf(mesh.material as THREE.MeshStandardMaterial);
      return mesh;
    };
    // FRONT/BACK run past the corners so the side walls butt into them.
    const extend = wallId === "FRONT" || wallId === "BACK" ? WALL_T : 0;
    const openings = doors
      .filter((door) => door.wall === wallId)
      .map((door) => {
        const width = door.widthMm / 1000;
        const start = door.offsetMm / 1000;
        return {
          door,
          start: frame.flip ? length - start - width : start,
          width,
          height: Math.min((door.heightMm ?? dimensions.heightMm * 0.9) / 1000, h - 0.05),
        };
      })
      .sort((a, b) => a.start - b.start);

    // This wall's own treatment: its finish, a two-tone split, or panoramic glass.
    const treatment = layout.walls?.[wallId];
    const isGlass = !!treatment?.glass;
    const upper = treatment?.optionId && wallFinish(treatment.optionId) ? finish(wallFinish(treatment.optionId)) : wall;
    const split = !isGlass && treatment?.split ? treatment.split : null;
    const splitY = split ? split.heightMm / 1000 : 0;
    const lower = split ? (split.lowerOptionId && wallFinish(split.lowerOptionId) ? finish(wallFinish(split.lowerOptionId)) : wall) : null;
    const tag = { wall: wallId };
    const panel = (from: number, to: number, bottom: number, top: number, mat: THREE.MeshStandardMaterial) => {
      if (top - bottom < 0.002) return;
      solid(box(holder, [to - from, top - bottom, WALL_T], [(from + to) / 2, (bottom + top) / 2, WALL_T / 2], mat, tag));
    };

    let cursor = -extend;
    const piece = (from: number, to: number, bottom: number, top: number) => {
      if (to - from < 0.002 || top - bottom < 0.002) return;
      const a = Math.max(from, 0),
        b = Math.min(to, length);
      const skirt = layout.skirtingMm / 1000;
      if (isGlass) {
        // A thin glass pane in a slim frame: bottom rail (the kick plate), top rail.
        const rail = Math.max(skirt, 0.05);
        const pane = new THREE.Mesh(worldBox(to - from, top - bottom, 0.012), glassWall);
        pane.position.set((from + to) / 2, (bottom + top) / 2, WALL_T / 2);
        Object.assign(pane.userData, tag);
        holder.add(pane);
        solid(pane);
        if (b - a > 0.01) {
          if (bottom === 0) solid(box(holder, [b - a, rail, WALL_T], [(a + b) / 2, rail / 2, WALL_T / 2], skirtingMaterial, tag));
          if (top >= h - 0.001) solid(box(holder, [b - a, 0.045, WALL_T], [(a + b) / 2, h - 0.0225, WALL_T / 2], trim, tag));
        }
        return;
      }
      if (lower && bottom < splitY && top > splitY) {
        panel(from, to, bottom, splitY, lower);
        panel(from, to, splitY, top, upper);
      } else panel(from, to, bottom, top, lower && top <= splitY ? lower : upper);
      // The two-tone line: a slim steel trim where the bands meet.
      if (lower && bottom < splitY && top > splitY && b - a > 0.01)
        solid(box(holder, [b - a, 0.016, 0.008], [(a + b) / 2, splitY, -0.004], trim, tag));
      // Skirting gives the finish a readable scale; it stops at the doorways.
      if (bottom === 0 && b - a > 0.01 && skirt > 0.005)
        solid(box(holder, [b - a, skirt, 0.012], [(a + b) / 2, skirt / 2, -0.006], skirtingMaterial, tag));
      // The cove's light washing down the top of the wall.
      if (wash && top >= h - 0.001 && b - a > 0.01) {
        const band = Math.min(0.4, h * 0.18);
        const glowPlane = new THREE.Mesh(new THREE.PlaneGeometry(b - a, band), wash);
        glowPlane.rotation.y = Math.PI; // faces into the car
        glowPlane.position.set((a + b) / 2, h - band / 2, -0.002);
        holder.add(glowPlane);
        glowPlane.userData.solid = wash;
        glowPlane.userData.faded = fadedOf(wash, 0.1);
      }
    };
    for (const o of openings) {
      piece(cursor, o.start, 0, h);
      piece(o.start, o.start + o.width, o.height, h);
      cursor = Math.max(cursor, o.start + o.width);

      const selected = o.door.id === selectedDoorId;
      const frameMat = selected ? selectedFrame : frameMaterial;
      const tag = { doorId: o.door.id };
      const jamb = 0.035;
      const outline = (mesh: THREE.Mesh) => {
        mesh.userData.solid = mesh.material;
        mesh.userData.faded = fadedOf(mesh.material as THREE.MeshStandardMaterial, 0.4);
        return mesh;
      };
      for (const x of [o.start - jamb / 2, o.start + o.width + jamb / 2])
        outline(box(holder, [jamb, o.height + jamb, WALL_T + 0.03], [x, (o.height + jamb) / 2, WALL_T / 2], frameMat, tag));
      outline(box(holder, [o.width, jamb, WALL_T + 0.03], [o.start + o.width / 2, o.height + jamb / 2, WALL_T / 2], frameMat, tag));
      // Sill: the steel threshold that reads as "a way through" from any angle.
      box(holder, [o.width + jamb * 2, 0.012, WALL_T + 0.1], [o.start + o.width / 2, 0.006, WALL_T / 2], selected ? selectedFrame : sillMaterial, tag);

      // Only a HOME car carries its own leaves. Passenger, bed and freight cars
      // are an opening — jamb frame + sill — and their leaves are the landing
      // door's, which isn't part of the cabin.
      if (!leaves) continue;

      // Leaves parked open inside the cabin, so the opening stays clear.
      // (`leaf` lets walk-in mode shut them: lib/cabin/three/realism.)
      const leafTag = { ...tag, leaf: true };
      const opening: DoorOpening =
        o.door.opening ?? (doorOption?.code === "TELESCOPIC_SIDE" ? "SIDE_2" : "CENTER");
      const leafZ = -0.018;
      if (opening === "SWING") {
        // One leaf on a hinge at the door's plan-offset edge, swung 80° into
        // the cabin. Inward is local -z on every wall; on a flipped wall the
        // plan's start is the local right edge, so the hinge moves there and
        // the turn reverses to keep the leaf swinging inward.
        const flip = frame.flip;
        const hinge = new THREE.Group();
        hinge.position.set(flip ? o.start + o.width : o.start, 0, -0.005);
        hinge.rotation.y = flip ? -1.4 : 1.4;
        holder.add(hinge);
        const along = flip ? -1 : 1;
        const swingLeaf = solid(box(hinge, [o.width, o.height, 0.03], [(along * o.width) / 2, o.height / 2, -0.015], doorLeaf, leafTag));
        if (layout.carDoor && !glass) decorateLeaf(kit, swingLeaf, { w: o.width, h: o.height, depth: 0.03, spec: layout.carDoor });
        solid(box(hinge, [0.02, 0.14, 0.03], [along * (o.width - 0.07), Math.min(1.0, o.height * 0.5), -0.045], trim, leafTag));
      } else if (opening === "VERTICAL_BIPARTING") {
        // Both panels parked in the header zone above the opening; the lower
        // panel's top edge shows as a seam bar across the sill.
        const parked = Math.min(0.25, h - o.height - 0.02);
        if (parked > 0.01)
          solid(box(holder, [o.width, parked, 0.02], [o.start + o.width / 2, o.height + 0.01 + parked / 2, leafZ], doorLeaf, leafTag));
        solid(box(holder, [o.width, 0.02, 0.03], [o.start + o.width / 2, 0.022, leafZ], trim, leafTag));
      } else {
        const count = opening === "SIDE_3" ? 3 : 2;
        const leafW = o.width / count;
        const clear = (x: number) =>
          x - leafW / 2 >= 0 &&
          x + leafW / 2 <= length &&
          !openings.some((other) => other !== o && x + leafW / 2 > other.start && x - leafW / 2 < other.start + other.width);
        // A side stack parks past the far jamb, unless only the near side fits the whole stack.
        const stackAt = (side: 1 | -1, i: number) =>
          side > 0 ? o.start + o.width + leafW / 2 + i * 0.012 : o.start - leafW / 2 - i * 0.012;
        const fits = (side: 1 | -1) => Array.from({ length: count }, (_, i) => stackAt(side, i)).every(clear);
        const side: 1 | -1 = fits(1) || !fits(-1) ? 1 : -1;
        for (let i = 0; i < count; i++) {
          const x =
            opening === "CENTER"
              ? i === 0
                ? o.start - leafW / 2
                : o.start + o.width + leafW / 2
              : stackAt(side, i);
          const z = opening === "CENTER" ? leafZ : leafZ - i * 0.022;
          if (!clear(x)) continue;
          const slidingLeaf = solid(box(holder, [leafW, o.height, 0.02], [x, o.height / 2, z], doorLeaf, leafTag));
          if (layout.carDoor && !glass) decorateLeaf(kit, slidingLeaf, { w: leafW, h: o.height, depth: 0.02, spec: layout.carDoor });
        }
      }
    }
    piece(cursor, length + extend, 0, h);
    if (isGlass)
      // Slim end posts: the glass frame meets the corners.
      for (const x of [0.015, length - 0.015]) solid(box(holder, [0.03, h, WALL_T + 0.004], [x, h / 2, WALL_T / 2], trim, tag));

    /* ── v2 elements: panel seams and mid-rail on this wall; the landing outside its doors ── */
    if ((treatment?.panels && !isGlass) || treatment?.rail)
      holder.add(
        buildWallPanelling(kit, {
          lengthM: length,
          heightM: h,
          flip: frame.flip,
          skirtM: layout.skirtingMm / 1000,
          openings,
          panels: isGlass ? null : treatment?.panels,
          rail: treatment?.rail,
          tag,
        }),
      );
    if (showLanding) {
      const spec = layout.landing ?? LANDING_DEFAULT;
      const landingFrame = wallFinish(spec.frameOptionId);
      const landingWall = wallFinish(spec.wallOptionId);
      for (const o of openings)
        holder.add(
          buildLanding(kit, {
            start: o.start,
            width: o.width,
            height: o.height,
            lengthM: length,
            heightM: h,
            wallT: WALL_T,
            spec,
            frame: landingFrame ? finish(landingFrame, { roughness: 0.3 }) : trim,
            wall: landingWall ? finish(landingWall) : plain("landing-plaster", { color: "#ebe7e1", metalness: 0, roughness: 0.9 }),
            door: glass ? trim : finish(doorOption ?? ({ code: "STAINLESS" } as CabinOption), { roughness: 0.3 }),
          }),
        );
    }
  }

  /* control panel — where the customer put it, in the type they picked */
  const panelOption = pick("COP");
  if (cop) {
    const holder = s.parts.get(cop.wall)!.group.userData.frame as THREE.Group;
    const length = wallLengthMm(cop.wall, dimensions) / 1000;
    const opening = COP_WIDTH_MM / 1000;
    const start = cop.offsetMm / 1000;
    const from = s.parts.get(cop.wall)!.group.userData.flip ? length - start - opening : start;
    buildControlPanel(holder, from + opening / 2, h, panelOption?.code ?? "", layout.cop ?? null, {
      box: (parent, size, position, material) => box(parent, size, position, material, { surface: "COP" }),
      steel: finish(panelOption ?? ({ code: "STAINLESS" } as CabinOption), { roughness: 0.28 }),
      trim,
      fadedOf,
      plain,
    });
  }

  /* fixtures — where the layout puts them (see lib/cabin/layout.ts) */
  const handrail = pick("HANDRAIL");
  const mirror = pick("MIRROR");
  const layoutCtx = { dimensions, doors, cop, hasMirror: !!mirror, hasHandrail: !!handrail };
  /** A span along a wall in plan convention (mm from the start corner) → that wall's 3D frame (m). */
  const onWall = (wall: WallId, fromMm: number, widthMm: number) => {
    const length = wallLengthMm(wall, dimensions) / 1000;
    const start = fromMm / 1000;
    const width = widthMm / 1000;
    const from = s.parts.get(wall)!.group.userData.flip ? length - start - width : start;
    return { holder: s.parts.get(wall)!.group.userData.frame as THREE.Group, from, width };
  };
  /* ── v2 elements: handrail profile / ends / wrapped corners, feature panels, shaped mirrors, corners ── */
  if (handrail) {
    const style = layout.handrailStyle ?? null;
    const styled = kit.option(style?.optionId);
    const mat = finish(styled ?? handrail, { roughness: 0.25 });
    const y = layout.handrail.heightMm / 1000;
    for (const wall of layout.handrail.walls) {
      const ends = wrappedEnds(wall, layout, layoutCtx);
      const len = wallLengthMm(wall, dimensions);
      const flip = !!s.parts.get(wall)!.group.userData.flip;
      for (const [a, b] of handrailSegments(wall, layout, layoutCtx)) {
        const { holder, from, width } = onWall(wall, a, b - a);
        // A wrapped plan end, in the wall frame (which runs the other way on BACK / RIGHT).
        const atStart = ends.start && a <= 61;
        const atEnd = ends.end && b >= len - 61;
        const wrapped = flip ? { start: atEnd, end: atStart } : { start: atStart, end: atEnd };
        holder.add(buildHandrailRun(kit, { from, width, y, style, wrapped, material: mat, legacyFlat: handrail.code === "FLAT_STAINLESS" }));
      }
    }
  }

  for (const panel of featurePanelsOf(layout)) {
    const panelOption = wallFinish(panel.optionId);
    // Without a chosen finish the panel is a darker tone of the wall, so it still reads as an accent.
    const mat = panelOption ? finish(panelOption) : plain("feature-contrast", { color: "#3a3d42", metalness: 0.2, roughness: 0.45 });
    const [bottomMm, topMm] = panelBand(panel, layout, dimensions.heightMm);
    const { holder, from, width } = onWall(panel.wall, panel.offsetMm, panel.widthMm);
    holder.add(buildFeaturePanel(kit, { from, width, bottom: bottomMm / 1000, top: Math.min(topMm / 1000, h - 0.02), material: mat, edges: ledEdgesOf(panel) }));
  }

  if (mirror)
    for (const m of mirrorsOf(layout)) {
      const { holder, from, width } = onWall(m.wall, m.offsetMm, m.widthMm);
      const bottom = m.bottomMm / 1000;
      const height = Math.min(m.heightMm / 1000, h - bottom - 0.02);
      holder.add(buildMirror(kit, { from, width, bottom, height, style: layout.mirrorStyle }));
    }

  if (layout.corners && layout.corners.profile !== "SQUARE") {
    const { front, back } = buildCorners(kit, { w, d, h, skirt: layout.skirtingMm / 1000, spec: layout.corners });
    s.parts.get("FRONT")!.group.add(front);
    s.parts.get("BACK")!.group.add(back);
  }

  s.shadow.scale.set((w + 0.6) * 1.6, (d + 0.6) * 1.6, 1);
  s.shadow.position.set(0, -FLOOR_T - 0.002, 0);
}

/**
 * The button panel on its wall's inside face, centred at `centre` (metres along
 * the wall frame). Its look follows the CONTROL_PANEL option code: a stainless
 * faceplate with push buttons and a display, a black-glass touch panel, or a
 * full-height column. Unknown codes fall back to the stainless faceplate.
 */
function buildControlPanel(
  holder: THREE.Group,
  centre: number,
  h: number,
  code: string,
  details: CopDetails | null,
  kit: {
    box: (
      parent: THREE.Object3D,
      size: [number, number, number],
      position: [number, number, number],
      material: THREE.Material,
    ) => THREE.Mesh;
    steel: THREE.MeshStandardMaterial;
    trim: THREE.MeshStandardMaterial;
    fadedOf: (m: THREE.MeshStandardMaterial, opacity?: number) => THREE.MeshStandardMaterial;
    plain: (key: string, params: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
  },
) {
  const { box, steel, trim, fadedOf, plain } = kit;
  const glassPanel = /GLASS/.test(code);
  const column = /COLUMN/.test(code);
  // Chosen details win over what the panel option's code implies.
  const display = details?.display ?? (/TFT/.test(code) ? "TFT" : /LCD/.test(code) ? "LCD" : "DOT_MATRIX");
  const lcd = display !== "DOT_MATRIX";
  const tft = display === "TFT";

  const face = glassPanel
    ? plain("cop-glass", { color: "#0e1216", metalness: 0.4, roughness: 0.08, envMapIntensity: 1.2 })
    : steel;
  const screen = tft
    ? plain("cop-tft", { color: "#0a1a2e", emissive: "#8cc8ff", emissiveIntensity: 0.75, roughness: 0.12 })
    : plain(lcd ? "cop-lcd" : "cop-dot", {
        color: "#06090c",
        emissive: lcd ? "#5fb4ff" : "#ff7a1a",
        emissiveIntensity: lcd ? 0.9 : 1.1,
        roughness: 0.2,
      });
  const key = glassPanel
    ? plain("cop-touch", { color: "#1d2a33", emissive: "#8fd0ff", emissiveIntensity: 0.55, roughness: 0.15 })
    : plain("cop-button", { color: "#d9dde1", metalness: 0.85, roughness: 0.22 });
  const ring = plain("cop-ring", { color: "#3a4047", emissive: "#4aa3ff", emissiveIntensity: 0.35, roughness: 0.3 });
  const alarm = plain("cop-alarm", { color: "#d8a200", emissive: "#d8a200", emissiveIntensity: 0.25, roughness: 0.4 });

  const add = (size: [number, number, number], position: [number, number, number], material: THREE.MeshStandardMaterial) => {
    const mesh = box(holder, size, position, material);
    mesh.userData.solid = material;
    mesh.userData.faded = fadedOf(material, 0.35);
    return mesh;
  };

  // Faceplate: a column runs floor to ceiling; the others sit at hand height.
  const width = column ? COP_WIDTH_MM / 1000 : 0.24;
  const bottom = column ? 0.06 : 0.82;
  const top = column ? h - 0.06 : 1.82;
  const faceZ = -0.014;
  add([width, top - bottom, 0.012], [centre, (bottom + top) / 2, faceZ], face);
  // A thin frame so the plate reads against a wall of the same finish.
  add([width + 0.012, top - bottom + 0.012, 0.004], [centre, (bottom + top) / 2, -0.006], trim);

  // Display near the top of the button area.
  const displayY = column ? 1.72 : 1.64;
  add([width * (tft ? 0.74 : 0.62), tft ? 0.15 : lcd || glassPanel ? 0.1 : 0.06, 0.004], [centre, displayY, faceZ - 0.008], screen);

  // Floor buttons: two columns, top to bottom, then door open/close and alarm.
  const rows = 5;
  const pitch = 0.075;
  const firstY = displayY - 0.13;
  /** A round button: a short cylinder facing into the car. */
  const disc = (radius: number, depth: number, position: [number, number, number], material: THREE.MeshStandardMaterial) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, depth, 24), material);
    mesh.rotation.x = Math.PI / 2;
    mesh.position.set(...position);
    mesh.userData.surface = "COP";
    mesh.userData.solid = material;
    mesh.userData.faded = fadedOf(material, 0.35);
    holder.add(mesh);
    return mesh;
  };
  const round = details?.buttons === "ROUND";
  const dot = plain("cop-braille", { color: "#e8ebee", metalness: 0.6, roughness: 0.35 });
  for (let r = 0; r < rows; r++)
    for (const side of [-1, 1]) {
      const x = centre + side * width * 0.2;
      const y = firstY - r * pitch;
      if (round) {
        disc(0.026, 0.003, [x, y, faceZ - 0.007], glassPanel ? key : ring);
        if (!glassPanel) disc(0.019, 0.008, [x, y, faceZ - 0.01], key);
      } else if (glassPanel) add([0.042, 0.042, 0.003], [x, y, faceZ - 0.007], key);
      else {
        add([0.05, 0.05, 0.003], [x, y, faceZ - 0.007], ring);
        add([0.036, 0.036, 0.008], [x, y, faceZ - 0.01], key);
      }
      // Braille: a pair of raised dots beside each button, on the panel's outer side.
      if (details?.braille)
        for (const dy of [0.007, -0.007]) add([0.006, 0.006, 0.004], [x + side * 0.038, y + dy, faceZ - 0.008], dot);
    }
  // Door open / close: a pair below the floor buttons, each with a small arrow mark.
  const doorY = firstY - rows * pitch - 0.005;
  const mark = plain("cop-mark", { color: "#1b2026", metalness: 0.2, roughness: 0.5 });
  for (const side of [-1, 1]) {
    const x = centre + side * width * 0.2;
    if (round) disc(0.02, 0.008, [x, doorY, faceZ - 0.01], key);
    else add([0.036, 0.036, 0.008], [x, doorY, faceZ - 0.01], key);
    // ◄► / ►◄ read as two short bars; enough at viewing distance.
    for (const dx of [-0.006, 0.006]) add([0.004, 0.014, 0.002], [x + dx, doorY, faceZ - 0.0145], mark);
  }
  const alarmY = doorY - 0.07;
  if (round) disc(0.022, 0.008, [centre, alarmY, faceZ - 0.01], alarm);
  else add([0.042, 0.042, 0.008], [centre, alarmY, faceZ - 0.01], alarm);
  // Intercom speaker grille: a few slots under the alarm (not on a column, where it sits higher already).
  if (!column && !glassPanel)
    for (let i = 0; i < 4; i++) add([width * 0.36, 0.003, 0.002], [centre, alarmY - 0.05 - i * 0.008, faceZ - 0.008], mark);
}
