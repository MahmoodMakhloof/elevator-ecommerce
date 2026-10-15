"use client";

/**
 * The seam between the 3D studio (components/cabin/Cabin3DView.tsx) and the
 * immersive features built on it — walk-in mode, the mirror, photo mode, AR
 * and 3D export. Cabin3DView publishes its live scene here while it is
 * mounted; everything else reads it through {@link getStudio} /
 * {@link useStudioBridge}, so the view itself only needs a few clearly marked
 * hook calls.
 *
 * Type-only three.js imports: this module ships in the studio page's first
 * load and must not pull three in with it.
 */
import { useSyncExternalStore } from "react";
import type * as THREE from "three";
import type { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { DoorPlacement, Dimensions } from "@/lib/cabin/geometry";
import type { CabinLayout } from "@/lib/cabin/layout";
import type { ElevatorType } from "@/lib/cabin/types";
import type { Realism } from "./realism";

/** The design a build was made from (what the realism pass needs to dress it). */
export interface BuiltDesign {
  dimensions: Dimensions;
  doors: DoorPlacement[];
  elevatorType: ElevatorType;
  layout: CabinLayout;
}

/** Extension points Cabin3DView honours on every frame and build. */
export interface StudioExt {
  /**
   * While true an immersive mode owns the camera: orbit controls neither move
   * it nor react, fit() leaves it alone, and every wall is drawn solid.
   */
  takeover: boolean;
  /** While true the live loop draws nothing (an offline render is using the renderer). */
  suspended: boolean;
  /** Called each frame after the walls' x-ray state is applied, before drawing. */
  beforeRender: Set<() => void>;
  /** Called after each cabin rebuild. */
  afterBuild: Set<(design: BuiltDesign) => void>;
}

export function createStudioExt(): StudioExt {
  return { takeover: false, suspended: false, beforeRender: new Set(), afterBuild: new Set() };
}

/** The live studio, as published by Cabin3DView. */
export interface StudioApi {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  /** The cabin group (floor, ceiling and the four walls as named part groups). */
  cabin: THREE.Group;
  parts: Map<string, { group: THREE.Group }>;
  /** Interior size in metres (updated in place on every build). */
  size: { w: number; d: number; h: number };
  interiorLight: THREE.PointLight;
  /** Contact shadow under the car (hidden in exports). */
  shadow: THREE.Mesh;
  requestRender: () => void;
  fit: (keepDirection: boolean) => void;
  ext: StudioExt;
  /** The view toggles as they stand. */
  view: () => { exploded: boolean; inside: boolean; xray: boolean };
  /** Leaves the exploded and inside views (back to the plain outside view). */
  assemble: () => void;
  /** The last design built into the scene. */
  design: () => BuiltDesign | null;
  /** The realism pass dressing the live scene (closed doors, shadows, mirror). */
  realism: () => Realism | null;
  /** Backdrop colour of exported images. */
  background: string;
}

let current: StudioApi | null = null;
const listeners = new Set<() => void>();

/** Cabin3DView: publish the studio; call the returned function on unmount. */
export function attachStudio(api: StudioApi): () => void {
  current = api;  listeners.forEach((l) => l());
  return () => {
    if (current === api) {
      current = null;
      listeners.forEach((l) => l());
    }
  };
}

export function getStudio(): StudioApi | null {
  return current;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The live studio (null while the 3D view is not mounted), re-rendering when it comes or goes. */
export function useStudioBridge(): StudioApi | null {
  return useSyncExternalStore(subscribe, getStudio, () => null);
}

/** Resolves with the studio once it is mounted (or null after `timeoutMs`). */
export function waitForStudio(timeoutMs = 4000): Promise<StudioApi | null> {
  if (current) return Promise.resolve(current);
  return new Promise((resolve) => {
    const done = (value: StudioApi | null) => {
      clearTimeout(timer);
      unsubscribe();
      resolve(value);
    };
    const unsubscribe = subscribe(() => {
      if (current) done(current);
    });
    const timer = setTimeout(() => done(current), timeoutMs);
  });
}
