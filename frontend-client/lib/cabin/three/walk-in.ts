"use client";

/**
 * Walk-in mode «ادخل الكابينة»: the camera flies in through the door to eye
 * height, then the visitor looks around by dragging (or by moving their
 * phone) and steps about with WASD / the arrow keys / the on-screen pad,
 * never through a wall. Leaving flies back to exactly where they were.
 *
 * The controller borrows the live studio's camera through the bridge
 * (`ext.takeover`), so orbiting, fitting and x-ray all stand aside while it
 * runs; it only asks for frames while something moves.
 */
import * as THREE from "three";
import type { StudioApi } from "./studio-bridge";
import {
  angleDelta,
  clampToCabin,
  dragLook,
  easeInOutCubic,
  entryPose,
  inputFromKeys,
  orientationQuaternion,
  quaternionYaw,
  stepWalk,
  WALK_KEYS,
  type WalkInput,
  type WalkPose,
} from "./walk";

export interface WalkInController {
  /** Flies back out and hands the camera back. Resolves once the flight lands. */
  exit(): Promise<void>;
  /** Phone motion look on/off. Resolves false when it is unavailable or refused. */
  setMotion(on: boolean): Promise<boolean>;
  /** On-screen pad: hold a direction (0 to release). */
  setPad(input: Partial<WalkInput>): void;
  readonly active: boolean;
}

const FLIGHT_MS = 900;
const WALK_FOV = 80;

type OrientationCtor = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<"granted" | "denied"> };

/** Whether this device can offer "look by moving your phone". */
export function motionLookAvailable(): boolean {
  if (typeof window === "undefined" || !("DeviceOrientationEvent" in window)) return false;
  return window.matchMedia?.("(pointer: coarse)").matches ?? false;
}

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || !!target.closest("input, textarea, select, [contenteditable='true']");
}

export function startWalkIn(api: StudioApi, opts: { onExit?: () => void } = {}): WalkInController {
  const { camera, renderer, controls, ext } = api;
  const canvas = renderer.domElement;
  const realism = api.realism();
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

  if (api.view().exploded || api.view().inside) api.assemble();

  const saved = {
    position: camera.position.clone(),
    quaternion: camera.quaternion.clone(),
    fov: camera.fov,
    size: `${api.size.w}x${api.size.d}x${api.size.h}`,
  };
  ext.takeover = true;
  controls.enabled = false;
  realism?.setDoorsClosed(true);

  let pose: WalkPose = entryPose(api.size);
  let active = true;
  let flying = true;
  const keys = new Set<string>();
  const pad: WalkInput = { forward: 0, strafe: 0, turn: 0 };
  let raf = 0;
  let last = 0;
  let motion: { onEvent: (e: DeviceOrientationEvent) => void; offset: number | null } | null = null;

  const euler = new THREE.Euler(0, 0, 0, "YXZ");
  const applyPose = () => {
    camera.position.set(pose.x, pose.y, pose.z);
    if (!motion) {
      euler.set(pose.pitch, pose.yaw, 0, "YXZ");
      camera.quaternion.setFromEuler(euler);
    }
    api.requestRender();
  };

  /** A flight from the camera's pose to `to` (position, quaternion, fov). */
  const fly = (to: { position: THREE.Vector3; quaternion: THREE.Quaternion; fov: number }) =>
    new Promise<void>((resolve) => {
      const from = { position: camera.position.clone(), quaternion: camera.quaternion.clone(), fov: camera.fov };
      const started = performance.now();
      const tick = () => {
        const t = reduced ? 1 : Math.min(1, (performance.now() - started) / FLIGHT_MS);
        const k = easeInOutCubic(t);
        camera.position.lerpVectors(from.position, to.position, k);
        camera.quaternion.slerpQuaternions(from.quaternion, to.quaternion, k);
        camera.fov = from.fov + (to.fov - from.fov) * k;
        camera.updateProjectionMatrix();
        api.requestRender();
        if (t < 1) raf = requestAnimationFrame(tick);
        else resolve();
      };
      tick();
    });

  const moving = () => {
    const k = inputFromKeys(keys);
    return { forward: k.forward + pad.forward, strafe: k.strafe + pad.strafe, turn: k.turn + pad.turn };
  };

  const loop = (now: number) => {
    raf = 0;
    if (!active || flying) return;
    const input = moving();
    if (!input.forward && !input.strafe && !input.turn) return;
    const dt = last ? (now - last) / 1000 : 1 / 60;
    last = now;
    const before = pose.yaw;
    pose = stepWalk(pose, input, dt, api.size);
    if (motion && motion.offset !== null) motion.offset += angleDelta(before, pose.yaw);
    applyPose();
    raf = requestAnimationFrame(loop);
  };
  const kick = () => {
    if (!raf && !flying) {
      last = 0;
      raf = requestAnimationFrame(loop);
    }
  };

  /* ------------------------------------------------------------ look */
  let drag: { id: number; x: number; y: number } | null = null;
  const onDown = (e: PointerEvent) => {
    if (flying || drag) return;
    // A long look-around drag must not start a text selection across the page.
    e.preventDefault();
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* not capturable (synthetic event) */
    }
  };
  const onMove = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id || motion) return;
    const look = dragLook(pose, e.clientX - drag.x, e.clientY - drag.y);
    drag = { ...drag, x: e.clientX, y: e.clientY };
    pose = { ...pose, ...look };
    applyPose();
  };
  const onUp = (e: PointerEvent) => {
    if (drag && e.pointerId === drag.id) drag = null;
  };
  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    camera.fov = Math.min(Math.max(camera.fov + Math.sign(e.deltaY) * 3, 45), 95);
    camera.updateProjectionMatrix();
    api.requestRender();
  };

  /* ------------------------------------------------------------ keys */
  const onKeyDown = (e: KeyboardEvent) => {
    if (isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "Escape") {
      e.preventDefault();
      void controller.exit();
      return;
    }
    if (!WALK_KEYS.has(e.code)) return;
    e.preventDefault();
    keys.add(e.code);
    kick();
  };
  const onKeyUp = (e: KeyboardEvent) => keys.delete(e.code);
  const onBlur = () => keys.clear();

  /* ------------------------------------------------------------ back button */
  let pushed = false;
  try {
    window.history.pushState({ ...(window.history.state ?? {}), montraWalkIn: true }, "");
    pushed = true;
  } catch {
    /* history unavailable (sandboxed frame) */
  }
  const onPop = () => {
    pushed = false;
    void controller.exit();
  };

  /* ------------------------------------------------------------ rebuilds */
  const onBuild = () => {
    // A finish or size changed while inside: stay inside the (new) walls.
    const { x, z } = clampToCabin(pose.x, pose.z, api.size);
    pose = { ...pose, x, z, y: entryPose(api.size).y };
    if (!flying) applyPose();
  };

  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onBlur);
  window.addEventListener("popstate", onPop);
  ext.afterBuild.add(onBuild);
  const prevCursor = canvas.style.cursor;
  canvas.style.cursor = "grab";

  const entry = new THREE.Quaternion().setFromEuler(new THREE.Euler(pose.pitch, pose.yaw, 0, "YXZ"));
  void fly({ position: new THREE.Vector3(pose.x, pose.y, pose.z), quaternion: entry, fov: WALK_FOV }).then(() => {
    flying = false;
    kick();
  });

  const stopMotion = () => {
    if (!motion) return;
    window.removeEventListener("deviceorientation", motion.onEvent);
    motion = null;
    euler.setFromQuaternion(camera.quaternion, "YXZ");
    pose = { ...pose, yaw: euler.y, pitch: euler.x };
  };

  const controller: WalkInController = {
    get active() {
      return active;
    },

    async exit() {
      if (!active) return;
      active = false;
      cancelAnimationFrame(raf);
      raf = 0;
      stopMotion();
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("popstate", onPop);
      ext.afterBuild.delete(onBuild);
      canvas.style.cursor = prevCursor;
      if (pushed && window.history.state?.montraWalkIn) {
        pushed = false;
        window.history.back();
      }
      opts.onExit?.();
      flying = true;
      await fly(saved);
      realism?.setDoorsClosed(false);
      ext.takeover = false;
      controls.enabled = !api.view().inside;
      // The car changed size while inside: frame it afresh.
      if (`${api.size.w}x${api.size.d}x${api.size.h}` !== saved.size) api.fit(true);
      api.requestRender();
    },

    async setMotion(on) {
      if (!on) {
        stopMotion();
        return true;
      }
      if (motion) return true;
      const Ctor = (typeof DeviceOrientationEvent !== "undefined" ? DeviceOrientationEvent : null) as OrientationCtor | null;
      if (!Ctor) return false;
      try {
        // iOS asks for permission, and only inside a tap.
        if (typeof Ctor.requestPermission === "function" && (await Ctor.requestPermission()) !== "granted") return false;
      } catch {
        return false;
      }
      const state = {
        offset: null as number | null,
        onEvent: (e: DeviceOrientationEvent) => {
          if (e.alpha === null || e.beta === null || e.gamma === null || !active) return;
          const screenAngle = window.screen?.orientation?.angle ?? 0;
          if (state.offset === null) {
            // Keep looking where the visitor was looking when motion started.
            state.offset = angleDelta(quaternionYaw(orientationQuaternion(e.alpha, e.beta, e.gamma, screenAngle)), pose.yaw);
          }
          const q = orientationQuaternion(e.alpha, e.beta, e.gamma, screenAngle, state.offset);
          camera.quaternion.set(q[0], q[1], q[2], q[3]);
          pose = { ...pose, yaw: quaternionYaw(q) };
          api.requestRender();
        },
      };
      motion = state;
      window.addEventListener("deviceorientation", state.onEvent);
      return true;
    },

    setPad(input) {
      Object.assign(pad, input);
      kick();
    },
  };
  return controller;
}
