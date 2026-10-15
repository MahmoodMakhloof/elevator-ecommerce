/**
 * The cabin as a 3D file: GLB (glTF binary — AR on Android, Blender,
 * SketchUp, three.js) and USDZ (AR Quick Look on iPhone/iPad).
 *
 * The export is built from the live scene without touching it: every cabin
 * mesh is copied (sharing its geometry, with a bookkeeping-free copy of its
 * material) into a fresh root at its assembled place — x-ray clones swapped
 * for the solid finishes, the exploded offsets left out, the studio's own
 * helpers (realism overlays, the mirror's reflection camera, the placement
 * ghost, lights) left behind. Model units are metres, so the file opens at
 * real-world size, floor at y = 0.
 *
 * The exporters (three/examples) are imported only when a file is asked for,
 * so they never weigh on the studio's first load.
 */
import * as THREE from "three";

export type ExportFormat = "glb" | "usdz";

/**
 * Opaque colour, normal and roughness maps travel as JPEG (GLTFExporter reads
 * `texture.userData.mimeType`): generated noise compresses poorly as PNG and
 * the file is meant for a phone. Anything with transparency stays PNG.
 */
function jpegTextures(material: THREE.MeshStandardMaterial) {
  if (material.transparent || material.alphaMap) return;
  for (const texture of [material.map, material.normalMap, material.roughnessMap]) {
    if (texture && !texture.userData.mimeType) texture.userData.mimeType = "image/jpeg";
  }
}

/** The cabin, assembled and solid, ready for an exporter (real-world metres). Free it with {@link disposeExportScene}. */
export function buildExportScene(cabin: THREE.Object3D, parts?: Map<string, { group: THREE.Group }>): THREE.Scene {
  const offsets: Array<[THREE.Object3D, THREE.Vector3]> = [];
  parts?.forEach(({ group }) => {
    offsets.push([group, group.position.clone()]);
    group.position.set(0, 0, 0);
  });
  cabin.updateMatrixWorld(true);
  const toCabin = cabin.matrixWorld.clone().invert();

  const scene = new THREE.Scene();
  const root = new THREE.Group();
  root.name = "MontraCabin";
  scene.add(root);
  const local = new THREE.Matrix4();
  // Copies of the live materials without their studio bookkeeping (userData
  // holds the x-ray clones), which exporters would otherwise write out as extras.
  const copies = new Map<THREE.Material, THREE.Material>();
  const exportable = (material: THREE.Material) => {
    let copy = copies.get(material);
    if (!copy) {
      const userData = material.userData;
      material.userData = {};
      try {
        copy = material.clone();
      } finally {
        material.userData = userData;
      }
      copies.set(material, copy);
    }
    return copy;
  };

  const visit = (obj: THREE.Object3D) => {
    if (obj.userData.noExport) return;
    if (obj instanceof THREE.Mesh) {
      const material = (obj.userData.solid as THREE.Material | undefined) ?? obj.material;
      const usable = !Array.isArray(material) && !(material as THREE.ShaderMaterial).isShaderMaterial;
      if (usable) {
        jpegTextures(material as THREE.MeshStandardMaterial);
        const copy = new THREE.Mesh(obj.geometry, exportable(material as THREE.Material));
        local.multiplyMatrices(toCabin, obj.matrixWorld);
        local.decompose(copy.position, copy.quaternion, copy.scale);
        const data = obj.userData;
        copy.name = String(data.surface ?? data.wall ?? (data.doorId ? "DOOR" : "PART")).toLowerCase();
        root.add(copy);
      }
    }
    obj.children.forEach(visit);
  };
  visit(cabin);

  for (const [group, position] of offsets) group.position.copy(position);
  cabin.updateMatrixWorld(true);
  return scene;
}

/** Frees the material copies an export scene made (textures and geometry stay the studio's). */
export function disposeExportScene(scene: THREE.Scene): void {
  const seen = new Set<THREE.Material>();
  scene.traverse((obj) => {
    if (obj instanceof THREE.Mesh && !seen.has(obj.material as THREE.Material)) {
      seen.add(obj.material as THREE.Material);
      (obj.material as THREE.Material).dispose();
    }
  });
}

/** Whether a buffer starts with the GLB magic ("glTF", version 2). */
export function isGlb(buffer: ArrayBuffer | Uint8Array): boolean {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  if (bytes.length < 12) return false;
  const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  const version = bytes[4] | (bytes[5] << 8) | (bytes[6] << 16) | (bytes[7] << 24);
  return magic === "glTF" && version === 2;
}

/** Strips every texture from an export scene's materials (when an image cannot be read back, e.g. a cross-origin photo). */
function stripTextures(scene: THREE.Scene): void {
  const seen = new Set<THREE.Material>();
  scene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const m = obj.material as THREE.MeshStandardMaterial;
    if (seen.has(m)) return;
    seen.add(m);
    if (m.roughnessMap) m.roughness = 0.4;
    m.map = m.normalMap = m.roughnessMap = m.alphaMap = m.metalnessMap = null;
  });
}

async function toGlb(scene: THREE.Scene): Promise<ArrayBuffer> {
  const { GLTFExporter } = await import("three/addons/exporters/GLTFExporter.js");
  const result = await new GLTFExporter().parseAsync(scene, { binary: true, onlyVisible: true, maxTextureSize: 1024 });
  if (!(result instanceof ArrayBuffer)) throw new Error("GLB export returned JSON");
  return result;
}

async function toUsdz(scene: THREE.Scene): Promise<Uint8Array> {
  const { USDZExporter } = await import("three/addons/exporters/USDZExporter.js");
  return new USDZExporter().parseAsync(scene, { quickLookCompatible: true, maxTextureSize: 1024 });
}

/** The cabin as a file. Falls back to an untextured model when a texture cannot be read. */
export async function exportCabin(
  cabin: THREE.Object3D,
  parts: Map<string, { group: THREE.Group }> | undefined,
  format: ExportFormat,
): Promise<Blob> {
  const run = async (scene: THREE.Scene) =>
    format === "glb"
      ? new Blob([await toGlb(scene)], { type: "model/gltf-binary" })
      : new Blob([(await toUsdz(scene)) as Uint8Array<ArrayBuffer>], { type: "model/vnd.usdz+zip" });
  const scene = buildExportScene(cabin, parts);
  try {
    return await run(scene);
  } catch {
    stripTextures(scene);
    return await run(scene);
  } finally {
    disposeExportScene(scene);
  }
}
