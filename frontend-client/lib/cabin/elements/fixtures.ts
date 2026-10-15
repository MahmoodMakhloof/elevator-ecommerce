import * as THREE from "three";
import {
  HANDRAIL_STYLE_DEFAULT,
  ledEdgesOf,
  MIRROR_STYLE_DEFAULT,
  RAIL_STANDOFF_MM,
  type HandrailStyle,
  type LedEdges,
  type MirrorStyle,
} from "../layout-pro";
import type { ElementKit } from "./kit";

/* --------------------------------------------------------------- handrail */

export interface HandrailRunInput {
  /** Frame metres: where the run starts and how long it is. */
  from: number;
  width: number;
  /** Rail centre height (m). */
  y: number;
  style: HandrailStyle | null | undefined;
  /** The run's ends that wrap a corner (no end cap; an elbow at the meeting point). */
  wrapped: { start: boolean; end: boolean };
  material: THREE.MeshStandardMaterial;
  /** Legacy look when no style is chosen: the flat stainless option is a bar. */
  legacyFlat?: boolean;
}

const tubeAlongX = (radius: number, length: number, squash = 1) => {
  const g = new THREE.CylinderGeometry(radius, radius, length, 20);
  g.rotateZ(Math.PI / 2);
  if (squash !== 1) g.scale(1, 1, squash);
  return g;
};

/**
 * One handrail run in a wall frame: the profile (round, flat, oval, double
 * tube), its stand-off brackets and its ends (returned to the wall, rounded
 * caps or cut open); a wrapped end gets a ball elbow where it meets the
 * neighbouring wall's rail. Every mesh is a HANDRAIL pick.
 */
export function buildHandrailRun(kit: ElementKit, input: HandrailRunInput): THREE.Group {
  const group = new THREE.Group();
  group.name = "v2-handrail";
  const pick = { surface: "HANDRAIL" };
  const style = input.style ?? null;
  const { from, width, y, material: mat } = input;
  const z = -RAIL_STANDOFF_MM / 1000;
  const add = (mesh: THREE.Mesh, m = mat) => {
    Object.assign(mesh.userData, pick);
    group.add(mesh);
    kit.fixture(mesh, m);
    return mesh;
  };

  if (!style) {
    // Today's look: a flat bar or a square-ish tube, two stand-offs.
    const flat = !!input.legacyFlat;
    kit.fixture(kit.box(group, [width, flat ? 0.06 : 0.035, flat ? 0.012 : 0.035], [from + width / 2, y, z], mat, pick), mat);
    for (const x of [from + width * 0.05, from + width * 0.95]) kit.fixture(kit.box(group, [0.02, 0.02, 0.05], [x, y, -0.03], kit.trim, pick), kit.trim);
    return group;
  }

  const d = (style.diameterMm ?? HANDRAIL_STYLE_DEFAULT.diameterMm) / 1000;
  const r = d / 2;
  const tubes: number[] = style.profile === "DOUBLE_TUBE" ? [y + r + 0.012, y - r - 0.012] : [y];
  const squash = style.profile === "OVAL" ? 0.6 : 1;
  const tubeR = style.profile === "DOUBLE_TUBE" ? r * 0.8 : r;

  for (const ty of tubes) {
    if (style.profile === "FLAT") {
      kit.fixture(kit.box(group, [width, d, 0.012], [from + width / 2, ty, z], mat, pick), mat);
    } else {
      const tube = add(new THREE.Mesh(tubeAlongX(tubeR, width, squash), mat));
      tube.position.set(from + width / 2, ty, z);
    }
    // Ends.
    for (const [x, end] of [
      [from, "start"],
      [from + width, "end"],
    ] as const) {
      if (input.wrapped[end]) {
        const ball = add(new THREE.Mesh(new THREE.SphereGeometry(tubeR * 1.05, 16, 12), mat));
        ball.position.set(x, ty, z);
        ball.scale.set(1, 1, squash);
        continue;
      }
      if (style.ends === "ROUNDED" && style.profile !== "FLAT") {
        const cap = add(new THREE.Mesh(new THREE.SphereGeometry(tubeR, 16, 12), mat));
        cap.position.set(x, ty, z);
        cap.scale.set(1, 1, squash);
      } else if (style.ends === "RETURN_TO_WALL") {
        // Turns back into the wall: an elbow and a short return.
        if (style.profile === "FLAT") {
          kit.fixture(kit.box(group, [0.012, d, -z], [x, ty, z / 2], mat, pick), mat);
        } else {
          const ret = new THREE.CylinderGeometry(tubeR, tubeR, -z, 16);
          ret.rotateX(Math.PI / 2);
          const leg = add(new THREE.Mesh(ret, mat));
          leg.position.set(x, ty, z / 2);
          const elbow = add(new THREE.Mesh(new THREE.SphereGeometry(tubeR, 16, 12), mat));
          elbow.position.set(x, ty, z);
        }
      }
    }
  }
  // Stand-off brackets about every 800 mm (at least two).
  const n = Math.max(2, Math.round(width / 0.8) + 1);
  for (let i = 0; i < n; i++) {
    const x = from + width * (0.08 + (0.84 * i) / (n - 1));
    const lowest = Math.min(...tubes);
    kit.fixture(kit.box(group, [0.014, 0.014, -z], [x, lowest - (style.profile === "FLAT" ? 0 : tubeR * 0.6), z / 2], kit.trim, pick), kit.trim);
  }
  return group;
}

/* ----------------------------------------------------------------- mirror */

/** The mirror's outline centred on (0, 0), metres. */
export function mirrorOutline(shape: MirrorStyle["shape"], w: number, h: number, radius: number): THREE.Shape {
  const s = new THREE.Shape();
  const x0 = -w / 2,
    y0 = -h / 2,
    x1 = w / 2,
    y1 = h / 2;
  if (shape === "ARCH") {
    const rr = w / 2;
    const top = Math.max(y0 + 0.01, y1 - rr);
    s.moveTo(x0, y0);
    s.lineTo(x1, y0);
    s.lineTo(x1, top);
    s.absarc(0, top, rr, 0, Math.PI, false);
    s.lineTo(x0, y0);
    return s;
  }
  const rr = shape === "ROUNDED" ? Math.max(0, Math.min(radius, w / 2 - 0.001, h / 2 - 0.001)) : 0;
  if (rr <= 0.001) {
    s.moveTo(x0, y0);
    s.lineTo(x1, y0);
    s.lineTo(x1, y1);
    s.lineTo(x0, y1);
    s.lineTo(x0, y0);
    return s;
  }
  s.moveTo(x0 + rr, y0);
  s.lineTo(x1 - rr, y0);
  s.absarc(x1 - rr, y0 + rr, rr, -Math.PI / 2, 0, false);
  s.lineTo(x1, y1 - rr);
  s.absarc(x1 - rr, y1 - rr, rr, 0, Math.PI / 2, false);
  s.lineTo(x0 + rr, y1);
  s.absarc(x0 + rr, y1 - rr, rr, Math.PI / 2, Math.PI, false);
  s.lineTo(x0, y0 + rr);
  s.absarc(x0 + rr, y0 + rr, rr, Math.PI, Math.PI * 1.5, false);
  return s;
}

const TINT: Record<MirrorStyle["tint"], string> = { CLEAR: "#dfe7ee", BRONZE: "#c9a684", GREY: "#9aa1a8" };
const FRAME_LOOK: Record<Exclude<MirrorStyle["frame"], "NONE">, THREE.MeshStandardMaterialParameters> = {
  THIN_STEEL: { color: "#c3cad1", metalness: 0.9, roughness: 0.25 },
  BRONZE: { color: "#8a6440", metalness: 0.85, roughness: 0.32 },
};

const extruded = (shape: THREE.Shape, depth: number) => {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 20 });
  g.translate(0, 0, -depth / 2);
  return g;
};

/**
 * A mirror in a wall frame: its shape (rectangle, rounded, arch, full height,
 * strip), tint and frame. `from`/`width` in frame metres; MIRROR picks.
 */
export function buildMirror(
  kit: ElementKit,
  input: { from: number; width: number; bottom: number; height: number; style: MirrorStyle | null | undefined },
): THREE.Group {
  const group = new THREE.Group();
  group.name = "v2-mirror";
  const style = input.style ?? MIRROR_STYLE_DEFAULT;
  const { width: w, height: h } = input;
  const shapedOutline = style.shape === "ROUNDED" || style.shape === "ARCH";
  // `mirror` asks the realism pass for a true (planar) reflection — rectangles only.
  const pick = shapedOutline ? { surface: "MIRROR" } : { surface: "MIRROR", mirror: true };
  const radius = style.radiusMm / 1000;
  const glass = kit.plain(`mirror:${style.tint}`, { color: TINT[style.tint], metalness: 1, roughness: 0.04, envMapIntensity: 1.4 });
  const cx = input.from + w / 2,
    cy = input.bottom + h / 2;
  const shaped = style.shape === "ROUNDED" || style.shape === "ARCH";
  if (!shaped && style.frame === "NONE") {
    // A plain rectangle stays the box it always was.
    kit.fixture(kit.box(group, [w, h, 0.008], [cx, cy, -0.024], glass, pick), glass);
    return group;
  }
  const face = new THREE.Mesh(extruded(mirrorOutline(style.shape, w, h, radius), 0.008), glass);
  face.position.set(cx, cy, -0.024);
  Object.assign(face.userData, pick);
  group.add(face);
  kit.fixture(face, glass);
  if (style.frame !== "NONE") {
    const t = 0.018;
    const outer = mirrorOutline(style.shape, w + 2 * t, h + 2 * t, radius + t);
    outer.holes.push(new THREE.Path(mirrorOutline(style.shape, w, h, radius).getPoints(24)));
    const mat = kit.plain(`mirror-frame:${style.frame}`, FRAME_LOOK[style.frame]);
    const frame = new THREE.Mesh(extruded(outer, 0.014), mat);
    // Grown by t on every side, the outline stays concentric with the glass (the arch's centre too).
    frame.position.set(cx, cy, -0.024);
    Object.assign(frame.userData, pick);
    group.add(frame);
    kit.fixture(frame, mat);
  }
  return group;
}

/* ---------------------------------------------------------- feature panel */

/**
 * A feature panel in a wall frame (frame metres, bottom/top from the floor)
 * with LED strips on the chosen edges.
 */
export function buildFeaturePanel(
  kit: ElementKit,
  input: { from: number; width: number; bottom: number; top: number; material: THREE.MeshStandardMaterial; edges: LedEdges },
): THREE.Group {
  const group = new THREE.Group();
  group.name = "v2-feature-panel";
  const { from, width, bottom, top, material: mat, edges } = input;
  const pick = { surface: "FEATURE_PANEL" };
  const h = top - bottom;
  kit.fixture(kit.box(group, [width, h, 0.016], [from + width / 2, bottom + h / 2, -0.014], mat, pick), mat);
  const glow = kit.glow;
  if (edges.sides)
    for (const x of [from + 0.008, from + width - 0.008]) kit.box(group, [0.012, Math.max(0.01, h - 0.04), 0.02], [x, bottom + h / 2, -0.02], glow, pick);
  if (edges.top) kit.box(group, [Math.max(0.01, width - 0.04), 0.012, 0.02], [from + width / 2, top - 0.008, -0.02], glow, pick);
  if (edges.bottom) kit.box(group, [Math.max(0.01, width - 0.04), 0.012, 0.02], [from + width / 2, bottom + 0.008, -0.02], glow, pick);
  return group;
}

export { ledEdgesOf };
