"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { Eye, Home, Layers, RotateCcw, ScanEye } from "lucide-react";
import {
  DEFAULT_DOOR_WIDTH,
  useCabinDesignStore,
} from "@/lib/store/cabinDesign.store";
import { materialAppearance } from "@/lib/cabin/materials";
import {
  COP_WIDTH_MM,
  findDoorSlot,
  wallLengthMm,
  WALLS,
  type CopPlacement,
  type Dimensions,
  type DoorPlacement,
  type WallId,
} from "@/lib/cabin/geometry";
import type { CabinCatalog, CabinOption } from "@/lib/cabin/types";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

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

function pickOption(catalog: CabinCatalog | null, selections: Record<string, string[]>, code: string) {
  const group = catalog?.groups.find((g) => g.code === code);
  return group?.options.find((o) => selections[group.id]?.includes(o.id));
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
  material: (key: string, make: () => THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial;
  requestRender: () => void;
  fit: (keepDirection: boolean) => void;
  size: { w: number; d: number; h: number };
}

export default function Cabin3DView({
  addMode = false,
  onPlaceDoor,
}: {
  addMode?: boolean;
  onPlaceDoor?: (wall: WallId, offsetMm: number) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const studio = useRef<Studio | null>(null);
  const dimensions = useCabinDesignStore((s) => s.dimensions);
  const doors = useCabinDesignStore((s) => s.doors);
  const catalog = useCabinDesignStore((s) => s.catalog);
  const selections = useCabinDesignStore((s) => s.selections);
  const selectedDoorId = useCabinDesignStore((s) => s.selectedDoorId);
  const selectDoor = useCabinDesignStore((s) => s.selectDoor);
  const cop = useCabinDesignStore((s) => s.cop);
  const [exploded, setExploded] = useState(false);
  const [xray, setXray] = useState(true);
  const [inside, setInside] = useState(false);
  const [failed, setFailed] = useState(false);
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  // Latest values for the long-lived event handlers, without re-creating the studio.
  const live = useRef({ addMode, onPlaceDoor, doors, dimensions, selectDoor, xray, inside, exploded });
  useEffect(() => {
    live.current = { addMode, onPlaceDoor, doors, dimensions, selectDoor, xray, inside, exploded };
  });

  /* ---------------------------------------------------------------- studio */
  useEffect(() => {
    const container = host.current;
    if (!container) return;
    let renderer: THREE.WebGLRenderer;
    const dpr = window.devicePixelRatio || 1;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: dpr < 2,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      // WebGL capability can only be checked against the mounted DOM.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setFailed(true);
      return;
    }
    renderer.setPixelRatio(Math.min(dpr, 1.75));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.domElement.style.display = "block";
    container.appendChild(renderer.domElement);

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
    const toCamera = new THREE.Vector3();

    /** See-through walls: whichever walls face the camera fade, the ceiling never does. */
    const applyXray = () => {
      const { xray, inside } = live.current;
      if (live.current.inside) {
        // Standing inside, every wall is wanted: nothing fades.
        for (const wall of WALLS)
          parts.get(wall)!.group.traverse((obj) => {
            if (obj instanceof THREE.Mesh && obj.userData.solid) obj.material = obj.userData.solid;
          });
        return;
      }
      toCamera.copy(camera.position).sub(target).setY(0).normalize();
      for (const wall of WALLS) {
        const faded = xray && !inside && OUTWARD[wall].dot(toCamera) > 0.35;
        parts.get(wall)!.group.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh) || !obj.userData.solid) return;
          obj.material = faded ? obj.userData.faded : obj.userData.solid;
        });
      }
    };

    let frame = 0;
    let disposed = false;
    const draw = () => {
      frame = 0;
      if (disposed) return;
      // update() repositions the camera from its own state even when disabled,
      // which would undo the look-around, so inside mode skips it.
      const moving = live.current.inside ? false : controls.update();
      applyXray();
      renderer.render(scene, camera);
      if (moving) requestRender();
    };
    const requestRender = () => {
      if (!frame && !disposed) frame = requestAnimationFrame(draw);
    };
    controls.addEventListener("change", requestRender);

    const fit = (keepDirection: boolean) => {
      const { w, d, h } = size;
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
      const vertical = THREE.MathUtils.degToRad(camera.fov / 2);
      const horizontal = Math.atan(Math.tan(vertical) * camera.aspect);
      const distance = (radius / Math.sin(Math.min(vertical, horizontal))) * 0.92;
      const direction = keepDirection
        ? camera.position.clone().sub(controls.target).normalize()
        : new THREE.Vector3(-0.55, 0.12, 1).normalize();
      if (!Number.isFinite(direction.x) || direction.lengthSq() === 0)
        direction.set(-0.55, 0.12, 1).normalize();
      controls.minDistance = Math.max(0.8, radius * 0.6);
      controls.maxDistance = distance * 2.2;
      controls.minPolarAngle = 0.12 * Math.PI;
      controls.maxPolarAngle = 0.58 * Math.PI;
      controls.target.copy(target);
      camera.position.copy(target).addScaledVector(direction, distance);
      controls.update();
      requestRender();
    };

    studio.current = {
      renderer, scene, camera, controls, cabin, parts, ghost, shadow, interiorLight,
      material, requestRender, fit, size,
    };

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
        .filter((i) => i.object.visible && (i.object.userData.wall || i.object.userData.doorId));
      // A see-through wall should not swallow a tap aimed at the wall behind it.
      const faded = (i: THREE.Intersection) =>
        (i.object as THREE.Mesh).material === i.object.userData.faded;
      return hits.find((i) => !faded(i)) ?? hits[0];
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
    const onMove = (event: PointerEvent) => {
      if (!live.current.addMode) {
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
      const doorH = (dimensions.heightMm * 0.9) / 1000;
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
    const onDown = (event: PointerEvent) => {
      down = { x: event.clientX, y: event.clientY };
      if (live.current.inside && !live.current.addMode) {
        turning = { x: event.clientX, y: event.clientY };
        canvas.setPointerCapture(event.pointerId);
      }
    };
    const onTurn = (event: PointerEvent) => {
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
      live.current.selectDoor((found?.object.userData.doorId as string | undefined) ?? null);
    };
    const onLeave = () => {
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
    const lost = (event: Event) => {
      event.preventDefault();
      setFailed(true);
    };
    canvas.addEventListener("webglcontextlost", lost);

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      resize.disconnect();
      controls.dispose();
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointermove", onTurn);
      canvas.removeEventListener("wheel", onZoom);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("webglcontextlost", lost);
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) obj.geometry.dispose();
      });
      materials.forEach((m) => m.dispose());
      (ghost.material as THREE.Material).dispose();
      (shadow.material as THREE.Material).dispose();
      shadowTexture.dispose();
      // Frees this context's GPU copy; the cached image is re-uploaded on the next mount.
      textureCache.forEach((t) => t.dispose());
      environment.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      studio.current = null;
    };
  }, []);

  /* ---------------------------------------------------------- cabin build */
  const lastDims = useRef("");
  useEffect(() => {
    const s = studio.current;
    if (!s) return;
    buildCabin(s, dimensions, doors, catalog, selections, selectedDoorId, cop);
    const key = `${dimensions.widthMm}x${dimensions.depthMm}x${dimensions.heightMm}`;
    if (key !== lastDims.current) {
      s.fit(lastDims.current !== "");
      lastDims.current = key;
    }
    s.requestRender();
  }, [dimensions, doors, catalog, selections, selectedDoorId, cop]);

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

  /* ---------------------------------------------- inside / x-ray / cursor */
  useEffect(() => {
    studio.current?.fit(false);
  }, [inside]);
  useEffect(() => {
    studio.current?.requestRender();
  }, [xray]);
  useEffect(() => {
    const s = studio.current;
    if (!s) return;
    s.renderer.domElement.style.cursor = addMode ? "copy" : "grab";
    if (!addMode && s.ghost.visible) {
      s.ghost.visible = false;
      s.requestRender();
    }
  }, [addMode]);

  const toggle = (on: boolean) =>
    cn(
      "inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors",
      on ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-white/70",
    );

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-gradient-to-b from-slate-100 to-stone-200 text-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 pt-3 sm:px-4">
        <span className="text-xs font-semibold uppercase tracking-widest">
          {L("استوديو الكابينة", "Cabin studio")} · 3D
        </span>
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-white/50 p-1 backdrop-blur">
          <button
            type="button"
            className={toggle(!inside)}
            aria-pressed={!inside}
            onClick={() => setInside(false)}
          >
            <Home className="size-3.5" />
            {L("من الخارج", "Outside")}
          </button>
          <button
            type="button"
            className={toggle(inside)}
            aria-pressed={inside}
            onClick={() => {
              setExploded(false);
              setInside(true);
            }}
          >
            <Eye className="size-3.5" />
            {L("من الداخل", "Inside")}
          </button>
          <span className="mx-0.5 h-5 w-px bg-slate-300" aria-hidden />
          <button
            type="button"
            className={toggle(xray)}
            aria-pressed={xray}
            disabled={inside}
            onClick={() => setXray((v) => !v)}
          >
            <ScanEye className="size-3.5" />
            {L("جدران شفافة", "See-through")}
          </button>
          <button
            type="button"
            className={toggle(exploded)}
            aria-pressed={exploded}
            onClick={() => {
              setInside(false);
              setExploded((v) => !v);
            }}
          >
            <Layers className="size-3.5" />
            {exploded
              ? L("تجميع الكابينة", "Assemble cabin")
              : L("عرض الأجزاء", "Explore parts")}
          </button>
          <button
            type="button"
            className={toggle(false)}
            onClick={() => studio.current?.fit(false)}
          >
            <RotateCcw className="size-3.5" />
            {L("إعادة العرض", "Reset view")}
          </button>
        </div>
      </div>
      {failed ? (
        <p role="status" className="p-12 text-center">
          {L(
            "العرض ثلاثي الأبعاد غير متاح على جهازك. استخدم المسقط الأفقي أو الواجهة.",
            "3D is unavailable on this device. Use the top or front view.",
          )}
        </p>
      ) : (
        <div className="relative">
          <div
            ref={host}
            className="h-[380px] w-full min-w-0 touch-none overflow-hidden sm:h-[520px]"
            role="img"
            aria-label={L(
              "معاينة تفاعلية للكابينة ثلاثية الأبعاد",
              "Interactive 3D cabin preview",
            )}
          />
          {addMode && (
            <p className="pointer-events-none absolute inset-x-0 top-3 mx-auto w-fit rounded-full bg-slate-900/85 px-3 py-1 text-xs font-medium text-white">
              {L(
                "اضغط على أي جدار لإضافة باب هناك",
                "Tap a wall to place a door there",
              )}
            </p>
          )}
        </div>
      )}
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
    </div>
  );
}

/* ================================================================ builder */

function buildCabin(
  s: Studio,
  dimensions: Dimensions,
  doors: DoorPlacement[],
  catalog: CabinCatalog | null,
  selections: Record<string, string[]>,
  selectedDoorId: string | null,
  cop: CopPlacement | null,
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

  const pick = (code: string) => pickOption(catalog, selections, code);
  const finish = (option: CabinOption | undefined, tweak?: Partial<THREE.MeshStandardMaterialParameters>) => {
    const look = materialAppearance(option);
    const key = JSON.stringify([look, tweak]);
    return s.material(key, () => {
      const m = new THREE.MeshStandardMaterial({
        color: look.color,
        metalness: look.metalness,
        roughness: look.roughness,
        envMapIntensity: 0.9,
        ...tweak,
      });
      m.userData.fades = [];
      if (look.texture)
        whenTextureReady(look.texture, (texture) => {
          // Binding a texture before it decodes would paint the panel black.
          for (const target of [m, ...(m.userData.fades as THREE.Material[])]) {
            (target as THREE.MeshStandardMaterial).map = texture;
            target.needsUpdate = true;
          }
          s.requestRender();
        });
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
    const tile = material === floor ? 0.9 : TEXTURE_TILE_M;
    const mesh = new THREE.Mesh(worldBox(sx, sy, sz, tile), material);
    mesh.position.set(x, y, z);
    Object.assign(mesh.userData, userData);
    parent.add(mesh);
    return mesh;
  };

  const wallOption = pick("WALL_MATERIAL");
  const doorOption = pick("DOOR_STYLE");
  const ceilingOption = pick("CEILING_DESIGN");
  const wall = finish(wallOption);
  const floor = finish(pick("FLOOR_MARBLE"));
  const ceiling = finish(ceilingOption);
  const trim = plain("trim", { color: "#b9c1c9", metalness: 0.9, roughness: 0.25 });
  const shell = plain("shell", { color: "#9aa3ab", metalness: 0.4, roughness: 0.6 });
  const glass = doorOption?.code === "GLASS_AUTOMATIC";
  const doorLeaf = glass
    ? plain("glass-leaf", { color: "#c7e3e6", metalness: 0.1, roughness: 0.05, transparent: true, opacity: 0.35, depthWrite: false })
    : finish(doorOption);
  const frameMaterial = glass ? trim : finish(doorOption, { roughness: 0.3 });
  const selectedFrame = plain("selected-frame", {
    color: "#2f5bd3", emissive: "#2f5bd3", emissiveIntensity: 0.25, metalness: 0.5, roughness: 0.35,
  });
  const glow = plain("glow", { color: "#fff7e0", emissive: "#fff0c5", emissiveIntensity: 2.2 });

  /* floor */
  const floorGroup = s.parts.get("FLOOR")!.group;
  box(floorGroup, [w + WALL_T * 2, FLOOR_T, d + WALL_T * 2], [0, -FLOOR_T / 2, 0], shell);
  box(floorGroup, [w, 0.01, d], [0, 0.005, 0], floor);

  /* ceiling — always complete; its design shows on the underside */
  const ceilingGroup = s.parts.get("CEILING")!.group;
  box(ceilingGroup, [w + WALL_T * 2, CEILING_T, d + WALL_T * 2], [0, h + CEILING_T / 2, 0], shell);
  box(ceilingGroup, [w, 0.012, d], [0, h - 0.006, 0], ceiling);
  const underside = h - 0.02;
  const ceilingCode = ceilingOption?.code ?? "";
  const lightCode = pick("LIGHTING")?.code ?? "";
  if (ceilingCode === "WOODEN_SLAT")
    for (let i = 0, n = Math.max(5, Math.round(w / 0.16)); i < n; i++)
      box(ceilingGroup, [(w / n) * 0.6, 0.03, d * 0.92], [-w / 2 + (w / n) * (i + 0.5), h - 0.027, 0], ceiling);
  if (ceilingCode === "BACKLIT_ACRYLIC")
    box(ceilingGroup, [w * 0.8, 0.012, d * 0.8], [0, underside, 0], glow);
  if (/FRAME|STRIP/.test(`${ceilingCode} ${lightCode}`)) {
    for (const sign of [-1, 1]) {
      box(ceilingGroup, [w * 0.86, 0.012, 0.03], [0, underside, (sign * d * 0.43)], glow);
      box(ceilingGroup, [0.03, 0.012, d * 0.86], [(sign * w * 0.43), underside, 0], glow);
    }
  }
  if (/SPOT/.test(`${ceilingCode} ${lightCode}`)) {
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
  const lit = /SPOT|FRAME|STRIP|BACKLIT/.test(`${ceilingCode} ${lightCode}`);
  s.interiorLight.position.set(0, h - 0.15, 0);
  s.interiorLight.intensity = lit ? 4 : 2;
  s.interiorLight.distance = Math.max(w, d, h) * 1.6;

  /* walls — with real openings where the doors are */
  const doorWalls = new Set(doors.map((door) => door.wall));
  const panelCount = 2;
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

    let cursor = -extend;
    const piece = (from: number, to: number, bottom: number, top: number) => {
      if (to - from < 0.002 || top - bottom < 0.002) return;
      solid(
        box(holder, [to - from, top - bottom, WALL_T], [(from + to) / 2, (bottom + top) / 2, WALL_T / 2], wall, {
          wall: wallId,
        }),
      );
      // Skirting gives the finish a readable scale; it stops at the doorways.
      const a = Math.max(from, 0),
        b = Math.min(to, length);
      if (bottom === 0 && b - a > 0.01)
        solid(box(holder, [b - a, 0.06, 0.012], [(a + b) / 2, 0.03, -0.006], trim, { wall: wallId }));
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
      box(holder, [o.width + jamb * 2, 0.012, WALL_T + 0.1], [o.start + o.width / 2, 0.006, WALL_T / 2], selected ? selectedFrame : trim, tag);

      // Leaves parked open behind the wall inside the cabin, so the opening stays clear.
      const leafW = o.width / panelCount;
      const leafZ = -0.018;
      const centre = doorOption?.code !== "TELESCOPIC_SIDE";
      for (let i = 0; i < panelCount; i++) {
        const x = centre
          ? i === 0
            ? o.start - leafW / 2
            : o.start + o.width + leafW / 2
          : o.start + o.width + leafW / 2 + i * 0.012;
        if (x - leafW / 2 < 0 || x + leafW / 2 > length) continue;
        if (openings.some((other) => other !== o && x + leafW / 2 > other.start && x - leafW / 2 < other.start + other.width))
          continue;
        solid(box(holder, [leafW, o.height, 0.02], [x, o.height / 2, leafZ - i * 0.022], doorLeaf, tag));
      }
    }
    piece(cursor, length + extend, 0, h);
  }

  /* control panel — where the customer put it, in the type they picked */
  const panelOption = pick("CONTROL_PANEL");
  /** The panel's span along its wall, in that wall's frame (metres). */
  let copSpan: { wall: WallId; from: number; to: number } | null = null;
  if (cop) {
    const holder = s.parts.get(cop.wall)!.group.userData.frame as THREE.Group;
    const length = wallLengthMm(cop.wall, dimensions) / 1000;
    const opening = COP_WIDTH_MM / 1000;
    const start = cop.offsetMm / 1000;
    const from = s.parts.get(cop.wall)!.group.userData.flip ? length - start - opening : start;
    copSpan = { wall: cop.wall, from, to: from + opening };
    buildControlPanel(holder, from + opening / 2, h, panelOption?.code ?? "", {
      box,
      steel: finish(panelOption ?? ({ code: "STAINLESS" } as CabinOption), { roughness: 0.28 }),
      trim,
      fadedOf,
      plain,
    });
  }

  /* fixtures go on the first wall without a door */
  const handrail = pick("HANDRAIL");
  const railWall = (["BACK", "LEFT", "RIGHT"] as WallId[]).find((x) => !doorWalls.has(x));
  if (handrail && railWall) {
    const holder = s.parts.get(railWall)!.group.userData.frame as THREE.Group;
    const length = wallLengthMm(railWall, dimensions) / 1000;
    const mat = finish(handrail, { roughness: 0.25 });
    const flat = handrail.code === "FLAT_STAINLESS";
    // The rail stops short of a panel on the same wall rather than running through it.
    let [railFrom, railTo] = [length * 0.11, length * 0.89];
    if (copSpan?.wall === railWall && copSpan.to > railFrom && copSpan.from < railTo) {
      const left = copSpan.from - 0.08 - railFrom;
      const right = railTo - (copSpan.to + 0.08);
      if (left >= right) railTo = railFrom + Math.max(left, 0);
      else railFrom = railTo - Math.max(right, 0);
    }
    const railLength = railTo - railFrom;
    if (railLength > 0.25) {
      const rail = box(holder, [railLength, flat ? 0.06 : 0.035, flat ? 0.012 : 0.035], [(railFrom + railTo) / 2, 0.9, -0.06], mat);
      rail.userData.solid = mat;
      rail.userData.faded = fadedOf(mat);
      for (const x of [railFrom + railLength * 0.05, railTo - railLength * 0.05]) {
        const bracket = box(holder, [0.02, 0.02, 0.05], [x, 0.9, -0.03], trim);
        bracket.userData.solid = trim;
        bracket.userData.faded = fadedOf(trim);
      }
    }
  }
  const mirror = pick("MIRROR");
  if (mirror) {
    const mirrorWall: WallId | undefined =
      mirror.code === "SIDE_WALL"
        ? (["LEFT", "RIGHT"] as WallId[]).find((x) => !doorWalls.has(x))
        : doorWalls.has("BACK")
          ? undefined
          : "BACK";
    if (mirrorWall) {
      const holder = s.parts.get(mirrorWall)!.group.userData.frame as THREE.Group;
      const length = wallLengthMm(mirrorWall, dimensions) / 1000;
      const glassMat = plain("mirror", { color: "#dfe7ee", metalness: 1, roughness: 0.04, envMapIntensity: 1.4 });
      const full = mirror.code === "FULL_BACK_WALL";
      const mh = full ? h * 0.8 : h * 0.42;
      const m = box(holder, [length * (full ? 0.86 : 0.7), mh, 0.008], [length / 2, full ? h * 0.48 : h * 0.62, -0.006], glassMat);
      m.userData.solid = glassMat;
      m.userData.faded = fadedOf(glassMat);
    }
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
  const lcd = /LCD/.test(code);

  const face = glassPanel
    ? plain("cop-glass", { color: "#0e1216", metalness: 0.4, roughness: 0.08, envMapIntensity: 1.2 })
    : steel;
  const screen = plain(lcd ? "cop-lcd" : "cop-dot", {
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
  add([width * 0.62, lcd || glassPanel ? 0.1 : 0.06, 0.004], [centre, displayY, faceZ - 0.008], screen);

  // Floor buttons: two columns, top to bottom, then door open/close and alarm.
  const rows = 5;
  const pitch = 0.075;
  const firstY = displayY - 0.13;
  for (let r = 0; r < rows; r++)
    for (const side of [-1, 1]) {
      const x = centre + side * width * 0.2;
      const y = firstY - r * pitch;
      if (glassPanel) add([0.042, 0.042, 0.003], [x, y, faceZ - 0.007], key);
      else {
        add([0.05, 0.05, 0.003], [x, y, faceZ - 0.007], ring);
        add([0.036, 0.036, 0.008], [x, y, faceZ - 0.01], key);
      }
    }
  add([0.042, 0.042, 0.008], [centre, firstY - rows * pitch - 0.02, faceZ - 0.01], alarm);
}
