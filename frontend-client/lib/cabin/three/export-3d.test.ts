import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { buildExportScene, disposeExportScene, isGlb } from "./export-3d";

const WALL_T = 0.04;

/**
 * A cabin shaped like Cabin3DView's: part groups (which the exploded view
 * offsets), walls with an x-ray clone material, and studio-only helpers.
 */
function fakeCabin(w: number, d: number, h: number, exploded: boolean) {
  const cabin = new THREE.Group();
  const parts = new Map<string, { group: THREE.Group }>();
  const solid = new THREE.MeshStandardMaterial({ color: "#c0c0c0" });
  const faded = solid.clone();
  faded.transparent = true;
  faded.opacity = 0.14;
  solid.userData.fades = [faded];
  const add = (name: string, size: [number, number, number], at: [number, number, number], offset: [number, number, number]) => {
    const group = new THREE.Group();
    group.name = name;
    if (exploded) group.position.set(...offset);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), faded);
    mesh.position.set(...at);
    mesh.userData = { solid, faded, wall: name };
    group.add(mesh);
    cabin.add(group);
    parts.set(name, { group });
    return group;
  };
  add("FLOOR", [w + WALL_T * 2, 0.08, d + WALL_T * 2], [0, -0.04, 0], [0, -0.3, 0]);
  add("FRONT", [w + WALL_T * 2, h, WALL_T], [0, h / 2, d / 2 + WALL_T / 2], [0, 0, 0.55]);
  add("BACK", [w + WALL_T * 2, h, WALL_T], [0, h / 2, -d / 2 - WALL_T / 2], [0, 0, -0.55]);
  const left = add("LEFT", [WALL_T, h, d], [-w / 2 - WALL_T / 2, h / 2, 0], [-0.55, 0, 0]);
  // Studio helpers: an overlay and a shader-material mirror stay out of the file.
  const overlay = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), new THREE.MeshBasicMaterial());
  overlay.userData.noExport = true;
  left.add(overlay);
  left.add(new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.ShaderMaterial()));
  return { cabin, parts, solid, faded };
}

describe("3D export scene", () => {
  for (const exploded of [false, true]) {
    it(`is the assembled car at real size in metres${exploded ? " (from the exploded view)" : ""}`, () => {
      const { cabin, parts } = fakeCabin(1.1, 1.4, 2.3, exploded);
      const scene = buildExportScene(cabin, parts);
      const box = new THREE.Box3().setFromObject(scene);
      const size = box.getSize(new THREE.Vector3());
      expect(size.x).toBeCloseTo(1.1 + WALL_T * 2, 5);
      expect(size.z).toBeCloseTo(1.4 + WALL_T * 2, 5);
      expect(box.max.y).toBeCloseTo(2.3, 5);
      expect(box.min.y).toBeCloseTo(-0.08, 5);
      disposeExportScene(scene);
    });
  }

  it("leaves the live scene as it was", () => {
    const { cabin, parts } = fakeCabin(1, 1, 2, true);
    const before = [...parts.values()].map((p) => p.group.position.toArray());
    disposeExportScene(buildExportScene(cabin, parts));
    expect([...parts.values()].map((p) => p.group.position.toArray())).toEqual(before);
  });

  it("uses the solid finish, without the studio's bookkeeping, and skips helpers", () => {
    const { cabin, parts, solid } = fakeCabin(1, 1, 2, false);
    const scene = buildExportScene(cabin, parts);
    const meshes: THREE.Mesh[] = [];
    scene.traverse((o) => o instanceof THREE.Mesh && meshes.push(o));
    expect(meshes).toHaveLength(4);
    for (const m of meshes) {
      const material = m.material as THREE.MeshStandardMaterial;
      expect(material.transparent).toBe(false);
      expect(material.color.getHexString()).toBe(solid.color.getHexString());
      expect(material.userData).toEqual({});
    }
    // The live material keeps its x-ray list.
    expect(solid.userData.fades).toHaveLength(1);
    disposeExportScene(scene);
  });
});

describe("GLB header", () => {
  it("recognises the glTF 2 magic", () => {
    const header = new Uint8Array([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0, 12, 0, 0, 0]);
    expect(isGlb(header)).toBe(true);
    expect(isGlb(header.buffer)).toBe(true);
    expect(isGlb(new Uint8Array([0x67, 0x6c, 0x54, 0x46, 1, 0, 0, 0, 0, 0, 0, 0]))).toBe(false);
    expect(isGlb(new Uint8Array(4))).toBe(false);
  });
});
