import * as THREE from "three";
import { LANDING_FRAME_MM, type CarDoorSpec, type LandingSpec } from "../layout-pro";
import { cutSpans, type ElementKit } from "./kit";

/* --------------------------------------------------------------- car door */

const textures = new Map<string, THREE.Texture>();

/** A small repeating etch texture (hairlines or a diamond pattern); null without a DOM. */
function etchTexture(kind: "HAIRLINE_ETCHED" | "PATTERN"): THREE.Texture | null {
  const hit = textures.get(kind);
  if (hit) return hit;
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  if (!g) return null;
  g.clearRect(0, 0, 128, 128);
  if (kind === "HAIRLINE_ETCHED") {
    // Fine vertical hairlines of varying weight, like a brushed-and-etched leaf.
    for (let x = 0; x < 128; x += 2) {
      g.fillStyle = `rgba(20,24,28,${0.08 + ((x * 37) % 11) / 60})`;
      g.fillRect(x, 0, 1, 128);
    }
  } else {
    g.strokeStyle = "rgba(20,24,28,0.55)";
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(64, 0);
    g.lineTo(128, 64);
    g.lineTo(64, 128);
    g.lineTo(0, 64);
    g.closePath();
    g.stroke();
    g.strokeRect(0, 0, 128, 128);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  textures.set(kind, t);
  return t;
}

/**
 * Dresses one door leaf (a box `w × h × depth` metres, centred on the mesh):
 * the etched or patterned face on the side facing into the car (local −z)
 * and a glass vision window through the leaf. Children of the leaf, tagged
 * like it so a click still picks the door.
 */
export function decorateLeaf(kit: ElementKit, leaf: THREE.Mesh, input: { w: number; h: number; depth: number; spec: CarDoorSpec }): void {
  const { w, h, depth, spec } = input;
  const tag = { ...leaf.userData };
  delete tag.solid;
  delete tag.faded;
  if (spec.style !== "PLAIN") {
    const map = etchTexture(spec.style);
    if (map) {
      const key = `etch:${spec.style}`;
      const mat = kit.plain(key, { map, transparent: true, depthWrite: false, color: "#ffffff", metalness: 0.3, roughness: 0.6 });
      if (!mat.map) mat.map = map;
      const repeat = spec.style === "HAIRLINE_ETCHED" ? 8 : 6;
      const geometry = new THREE.PlaneGeometry(w * 0.96, h * 0.96);
      const uv = geometry.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w * repeat, uv.getY(i) * h * repeat);
      for (const side of [-1, 1]) {
        const face = new THREE.Mesh(geometry, mat);
        face.position.set(0, 0, side * (depth / 2 + 0.0008));
        if (side < 0) face.rotation.y = Math.PI;
        Object.assign(face.userData, tag);
        leaf.add(face);
      }
    }
  }
  const v = spec.vision;
  if (v) {
    const vw = Math.min(v.widthMm / 1000, w - 0.06);
    const vh = Math.min(v.heightMm / 1000, h - 0.1);
    const y = v.bottomMm / 1000 + vh / 2 - h / 2;
    const glass = kit.plain("vision-glass", { color: "#20303a", metalness: 0.2, roughness: 0.05, transparent: true, opacity: 0.55, envMapIntensity: 1.5 });
    const pane = kit.box(leaf, [vw, vh, depth + 0.004], [0, y, 0], glass, tag);
    kit.fixture(pane, glass, 0.3);
    const t = 0.008;
    for (const sy of [-1, 1]) kit.box(leaf, [vw + 2 * t, t, depth + 0.006], [0, y + (sy * (vh + t)) / 2, 0], kit.trim, tag);
    for (const sx of [-1, 1]) kit.box(leaf, [t, vh, depth + 0.006], [(sx * (vw + t)) / 2, y, 0], kit.trim, tag);
  }
}

/* ---------------------------------------------------------------- landing */

export interface LandingInput {
  /** The door opening in the wall frame (metres). */
  start: number;
  width: number;
  height: number;
  /** Interior wall length and cabin height (m). */
  lengthM: number;
  heightM: number;
  /** The car wall's thickness (m): the landing stands beyond it. */
  wallT: number;
  spec: LandingSpec;
  frame: THREE.MeshStandardMaterial;
  wall: THREE.MeshStandardMaterial;
  door: THREE.MeshStandardMaterial;
}

/**
 * The landing outside one car entrance, in that wall's frame (z outward): a
 * slice of lobby wall with the landing door closed in it, the architrave
 * (narrow, wide or a portal with a header), the hall call station beside the
 * door and the hall lantern or floor display above it, on a strip of lobby
 * floor. Untagged: it never fades with the x-ray and is not a pick target.
 */
export function buildLanding(kit: ElementKit, input: LandingInput): THREE.Group {
  const group = new THREE.Group();
  group.name = "v2-landing";
  const { start, width, height, heightM: H, spec } = input;
  const gap = 0.04;
  const thick = 0.12;
  const z0 = input.wallT + gap; // inner face of the landing wall
  const zc = z0 + thick / 2;
  const zOut = z0 + thick; // the lobby face
  const left = start - 1.1,
    right = start + width + 1.1;
  const top = H + 0.35;

  // Wall slice with the door opening cut out.
  for (const [a, b] of cutSpans(left, right, [[start, start + width]])) kit.box(group, [b - a, top, thick], [(a + b) / 2, top / 2, zc], input.wall);
  kit.box(group, [width, top - height, thick], [start + width / 2, (height + top) / 2, zc], input.wall);
  // Lobby floor strip.
  kit.box(group, [right - left, 0.02, 1.4], [(left + right) / 2, -0.01, zOut + 0.7], kit.plain("landing-floor", { color: "#d9d6d0", metalness: 0, roughness: 0.85 }));
  // Landing sill.
  kit.box(group, [width + 0.04, 0.012, thick + 0.06], [start + width / 2, 0.006, zc + 0.02], kit.trim);

  // Landing door leaves, closed (centre opening): two leaves and a seam.
  const leaf = input.door;
  for (const s of [0, 1]) kit.box(group, [width / 2 - 0.003, height, 0.025], [start + width / 4 + (s * width) / 2, height / 2, zc], leaf);
  kit.box(group, [0.004, height, 0.03], [start + width / 2, height / 2, zc], kit.plain("landing-seam", { color: "#1c1f23", roughness: 0.6 }));

  // Architrave on the lobby face.
  const fw = LANDING_FRAME_MM[spec.frame] / 1000;
  const fz = zOut + 0.012;
  const depth = spec.frame === "PORTAL" ? 0.05 : 0.024;
  const header = spec.frame === "PORTAL" ? 0.32 : fw;
  for (const x of [start - fw / 2, start + width + fw / 2]) kit.box(group, [fw, height + header, depth], [x, (height + header) / 2, fz], input.frame);
  kit.box(group, [width, header, depth], [start + width / 2, height + header / 2, fz], input.frame);
  if (spec.frame === "PORTAL") kit.box(group, [width + 2 * fw + 0.08, 0.05, depth + 0.04], [start + width / 2, height + header + 0.025, fz + 0.01], input.frame);

  // Hall lantern / floor display above the door (on the header for wide frames).
  const indicatorY = height + Math.max(header / 2, 0.16);
  const indZ = fz + depth / 2 + 0.006;
  if (spec.indicator === "DISPLAY") {
    kit.box(group, [0.34, 0.12, 0.012], [start + width / 2, indicatorY, indZ], kit.plain("landing-display", { color: "#07090b", metalness: 0.3, roughness: 0.2 }));
    kit.box(group, [0.26, 0.07, 0.004], [start + width / 2, indicatorY, indZ + 0.007], kit.plain("landing-display-lit", { color: "#0a1a2e", emissive: "#ff8a2a", emissiveIntensity: 1.1 }));
  } else if (spec.indicator === "ARROWS") {
    kit.box(group, [0.22, 0.1, 0.012], [start + width / 2, indicatorY, indZ], kit.plain("landing-display", { color: "#07090b", metalness: 0.3, roughness: 0.2 }));
    const arrow = kit.plain("landing-arrow", { color: "#e8fff0", emissive: "#3cff8a", emissiveIntensity: 1.2, side: THREE.DoubleSide });
    for (const [dx, up] of [
      [-0.05, true],
      [0.05, false],
    ] as const) {
      const s = 0.03;
      const k = up ? 1 : -1;
      const tri = new THREE.Shape([new THREE.Vector2(-s, -k * s * 0.7), new THREE.Vector2(s, -k * s * 0.7), new THREE.Vector2(0, k * s * 0.8)]);
      const mesh = new THREE.Mesh(new THREE.ShapeGeometry(tri), arrow);
      mesh.position.set(start + width / 2 + dx, indicatorY, indZ + 0.007);
      group.add(mesh);
    }
  }

  // Hall call station beside the door (side as seen from the landing; +x is the viewer's right).
  const lopX = spec.lop.side === "LEFT" ? start - fw - 0.16 : start + width + fw + 0.16;
  const lopY = spec.lop.heightMm / 1000;
  const lopZ = zOut + 0.008;
  if (spec.lop.style === "TOUCH") {
    kit.box(group, [0.1, 0.24, 0.012], [lopX, lopY, lopZ], kit.plain("lop-glass", { color: "#0e1216", metalness: 0.4, roughness: 0.08 }));
    for (const dy of [0.045, -0.045]) kit.box(group, [0.05, 0.05, 0.004], [lopX, lopY + dy, lopZ + 0.008], kit.plain("lop-touch", { color: "#1d2a33", emissive: "#8fd0ff", emissiveIntensity: 0.6 }));
  } else {
    kit.box(group, [0.1, 0.24, 0.01], [lopX, lopY, lopZ], kit.trim);
    const key = kit.plain("lop-button", { color: "#d9dde1", metalness: 0.85, roughness: 0.22 });
    const ring = kit.plain("lop-ring", { color: "#3a4047", emissive: "#4aa3ff", emissiveIntensity: 0.35, roughness: 0.3 });
    for (const dy of [0.045, -0.045]) {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.006, 24), ring);
      disc.rotation.x = Math.PI / 2;
      disc.position.set(lopX, lopY + dy, lopZ + 0.008);
      group.add(disc);
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.01, 24), key);
      btn.rotation.x = Math.PI / 2;
      btn.position.set(lopX, lopY + dy, lopZ + 0.01);
      group.add(btn);
    }
  }
  return group;
}
