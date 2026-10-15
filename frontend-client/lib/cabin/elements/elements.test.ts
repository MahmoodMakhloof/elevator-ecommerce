import * as THREE from "three";
import { describe, expect, it } from "vitest";
import type { ElementKit } from "./kit";
import { buildWallPanelling } from "./wall-panels";
import { buildFeaturePanel, buildHandrailRun, buildMirror, mirrorOutline } from "./fixtures";
import { buildCeilingFrame, buildCeilingLights, buildCorners, buildFloorInlay, dropCeiling } from "./surfaces";
import { buildLanding, decorateLeaf } from "./doors";
import { LANDING_DEFAULT } from "../layout-pro";

/** A kit with plain materials and real boxes, as the 3D view's would be. */
function testKit(): ElementKit & { options: Record<string, { id: string }> } {
  const mats = new Map<string, THREE.MeshStandardMaterial>();
  const plain = (key: string, params: THREE.MeshStandardMaterialParameters) => {
    if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial(params));
    return mats.get(key)!;
  };
  const options: Record<string, { id: string }> = { gold: { id: "gold" } };
  return {
    options,
    box: (parent, size, position, material, userData = {}) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
      mesh.position.set(...position);
      Object.assign(mesh.userData, userData);
      parent.add(mesh);
      return mesh;
    },
    finish: (option) => plain(`finish:${option?.id ?? "none"}`, { color: "#888888" }),
    plain,
    fixture: (mesh, mat) => {
      mesh.userData.solid = mat;
      mesh.userData.faded = mat;
      return mesh;
    },
    option: (id) => (id ? (options[id] as never) : undefined),
    trim: plain("trim", { color: "#b9c1c9" }),
    glow: plain("glow", { color: "#fff7e0" }),
  };
}
const meshes = (g: THREE.Object3D) => {
  const out: THREE.Mesh[] = [];
  g.traverse((o) => o instanceof THREE.Mesh && out.push(o));
  return out;
};
const box = (m: THREE.Mesh) => new THREE.Box3().setFromObject(m);

describe("wall panelling", () => {
  it("cuts seams between equal panels (only above a door head) and a rail around the doorway", () => {
    const kit = testKit();
    const g = buildWallPanelling(kit, {
      lengthM: 1.1,
      heightM: 2.3,
      flip: false,
      skirtM: 0.1,
      openings: [{ start: 0.15, width: 0.8, height: 2.1 }],
      panels: { count: 4, widthMm: null, joint: "V_GROOVE", jointOptionId: null },
      rail: { heightMm: 1000, sizeMm: 80, optionId: "gold" },
      tag: { wall: "FRONT" },
    });
    const seams = meshes(g).filter((m) => box(m).getSize(new THREE.Vector3()).y > 0.1);
    expect(seams).toHaveLength(3);
    // Every seam is over the doorway: it starts above the door head.
    for (const s of seams) expect(box(s).min.y).toBeGreaterThan(2.1);
    const rails = meshes(g).filter((m) => Math.abs(box(m).getCenter(new THREE.Vector3()).y - 1) < 0.01);
    expect(rails).toHaveLength(2);
    expect(meshes(g).every((m) => m.userData.wall === "FRONT" && m.userData.solid)).toBe(true);
  });

  it("mirrors the seams on a flipped wall and draws nothing for neither", () => {
    const kit = testKit();
    const g = buildWallPanelling(kit, { lengthM: 1.4, heightM: 2.3, flip: true, skirtM: 0.1, openings: [], panels: { count: 2, widthMm: null, joint: "FLUSH", jointOptionId: null }, rail: null, tag: {} });
    expect(meshes(g)).toHaveLength(1);
    expect(meshes(g)[0].position.x).toBeCloseTo(0.7);
    expect(meshes(buildWallPanelling(kit, { lengthM: 1, heightM: 2.3, flip: false, skirtM: 0.1, openings: [], panels: null, rail: null, tag: {} }))).toHaveLength(0);
  });
});

describe("fixtures", () => {
  it("builds a double-tube rail with returns, and a ball elbow at a wrapped end", () => {
    const kit = testKit();
    const style = { profile: "DOUBLE_TUBE" as const, diameterMm: 38, optionId: null, ends: "RETURN_TO_WALL" as const, wrapCorners: true };
    const g = buildHandrailRun(kit, { from: 0.06, width: 1, y: 0.9, style, wrapped: { start: true, end: false }, material: kit.trim });
    const spheres = meshes(g).filter((m) => m.geometry instanceof THREE.SphereGeometry);
    // Two tubes: a wrapped start (ball) and a returned end (elbow) on each.
    expect(spheres).toHaveLength(4);
    expect(meshes(g).every((m) => m.userData.surface === "HANDRAIL")).toBe(true);
    // Without a style the rail is the bar it always was.
    expect(meshes(buildHandrailRun(kit, { from: 0, width: 1, y: 0.9, style: null, wrapped: { start: false, end: false }, material: kit.trim }))).toHaveLength(3);
  });

  it("shapes mirrors: an arch outline peaks at the top centre, a frame wraps it", () => {
    const pts = mirrorOutline("ARCH", 0.6, 1, 0).getPoints(24);
    const top = Math.max(...pts.map((p) => p.y));
    expect(top).toBeCloseTo(0.5, 2);
    const kit = testKit();
    const framed = buildMirror(kit, { from: 0.2, width: 0.6, bottom: 1, height: 1, style: { shape: "ARCH", radiusMm: 0, frame: "BRONZE", tint: "GREY" } });
    expect(meshes(framed)).toHaveLength(2);
    expect(meshes(framed).every((m) => m.userData.surface === "MIRROR")).toBe(true);
    expect(meshes(buildMirror(kit, { from: 0, width: 0.6, bottom: 1, height: 1, style: null }))).toHaveLength(1);
  });

  it("lights the chosen edges of a feature panel", () => {
    const kit = testKit();
    const g = buildFeaturePanel(kit, { from: 0, width: 0.4, bottom: 0.9, top: 1.9, material: kit.trim, edges: { top: true, bottom: true, sides: false } });
    expect(meshes(g).filter((m) => m.material === kit.glow)).toHaveLength(2);
  });
});

describe("surfaces", () => {
  it("lays out spots, strips, a centre panel or a perimeter ring", () => {
    const kit = testKit();
    const lights = (layout: "SPOTS" | "LINEAR" | "CENTRE_PANEL" | "PERIMETER") =>
      meshes(buildCeilingLights(kit, { w: 1.1, d: 1.4, y: 2.28, lights: { layout, rows: 3, cols: 2, count: 4, direction: "ALONG_WIDTH", spotDiameterMm: 80 } })).filter((m) => m.material === kit.glow);
    expect(lights("SPOTS")).toHaveLength(6);
    expect(lights("LINEAR")).toHaveLength(4);
    expect(lights("CENTRE_PANEL")).toHaveLength(1);
    expect(lights("PERIMETER")).toHaveLength(4);
    expect(meshes(buildCeilingFrame(kit, { w: 1.1, d: 1.4, y: 2.28, material: kit.trim }))).toHaveLength(4);
  });

  it("lowers everything under the roof for a suspended ceiling", () => {
    const g = new THREE.Group();
    const roof = new THREE.Object3D();
    const panel = new THREE.Object3D();
    panel.position.y = 2.29;
    g.add(roof, panel);
    dropCeiling(g, 1, 0.12);
    expect(roof.position.y).toBe(0);
    expect(panel.position.y).toBeCloseTo(2.17);
  });

  it("lays a border and checker tiles on the floor, inside the car", () => {
    const kit = testKit();
    const g = buildFloorInlay(kit, { widthMm: 1100, depthMm: 1400, spec: { borderMm: 100, borderOptionId: null, pattern: "CHECKER", sillOptionId: null }, accent: kit.trim });
    expect(meshes(g)).toHaveLength(5);
    const bounds = new THREE.Box3().setFromObject(g);
    expect(bounds.min.x).toBeGreaterThanOrEqual(-0.5501);
    expect(bounds.max.z).toBeLessThanOrEqual(0.7001);
  });

  it("trims all four corners (front and back apart), or none when square", () => {
    const kit = testKit();
    const round = buildCorners(kit, { w: 1.1, d: 1.4, h: 2.3, skirt: 0.1, spec: { profile: "ROUNDED_TRIM", optionId: "gold" } });
    expect(meshes(round.front)).toHaveLength(2);
    expect(meshes(round.back)).toHaveLength(2);
    const angle = buildCorners(kit, { w: 1.1, d: 1.4, h: 2.3, skirt: 0.1, spec: { profile: "STEEL_ANGLE", optionId: null } });
    expect(meshes(angle.front)).toHaveLength(4);
    expect(meshes(buildCorners(kit, { w: 1.1, d: 1.4, h: 2.3, skirt: 0.1, spec: { profile: "SQUARE", optionId: null } }).back)).toHaveLength(0);
  });
});

describe("doors and the landing", () => {
  it("puts a vision window through a leaf, tagged as the door", () => {
    const kit = testKit();
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.4, 2, 0.02), kit.trim);
    leaf.userData = { doorId: "d1", solid: kit.trim, faded: kit.trim };
    decorateLeaf(kit, leaf, { w: 0.4, h: 2, depth: 0.02, spec: { style: "PLAIN", vision: { widthMm: 150, heightMm: 600, bottomMm: 1000 }, frameOptionId: null } });
    const glass = leaf.children[0] as THREE.Mesh;
    expect(glass.userData.doorId).toBe("d1");
    expect(glass.position.y).toBeCloseTo(1 + 0.3 - 1);
    expect(leaf.children.length).toBe(5);
  });

  it("builds the lobby slice outside the wall with the call station on the chosen side", () => {
    const kit = testKit();
    const at = (side: "LEFT" | "RIGHT") =>
      buildLanding(kit, {
        start: 0.15,
        width: 0.8,
        height: 2.1,
        lengthM: 1.1,
        heightM: 2.3,
        wallT: 0.04,
        spec: { ...LANDING_DEFAULT, lop: { ...LANDING_DEFAULT.lop, side } },
        frame: kit.trim,
        wall: kit.trim,
        door: kit.trim,
      });
    const left = at("LEFT");
    // Everything stands outside the car (z > 0 in the wall frame), never tagged for picking or x-ray.
    expect(new THREE.Box3().setFromObject(left).min.z).toBeGreaterThan(0);
    expect(meshes(left).every((m) => !m.userData.solid && !m.userData.surface)).toBe(true);
    const lopX = (g: THREE.Group) => meshes(g).find((m) => Math.abs(m.position.y - 1) < 0.001 && (m.geometry as THREE.BoxGeometry).parameters?.width === 0.1)!.position.x;
    expect(lopX(left)).toBeLessThan(0.15);
    expect(lopX(at("RIGHT"))).toBeGreaterThan(0.95);
  });
});
