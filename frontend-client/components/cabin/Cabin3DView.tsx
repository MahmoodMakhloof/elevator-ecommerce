"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { materialAppearance } from "@/lib/cabin/materials";
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/button";

export default function Cabin3DView() {
  const host = useRef<HTMLDivElement>(null);
  const cameraPose = useRef<{
    position: THREE.Vector3;
    target: THREE.Vector3;
  } | null>(null);
  const lastFit = useRef("");
  const previousParts = useRef<THREE.Vector3[]>([]);
  const rotate = useRef<(direction: number) => void>(() => {});
  const reset = useRef<() => void>(() => {});
  const dimensions = useCabinDesignStore((s) => s.dimensions);
  const doors = useCabinDesignStore((s) => s.doors);
  const catalog = useCabinDesignStore((s) => s.catalog);
  const selections = useCabinDesignStore((s) => s.selections);
  const [exploded, setExploded] = useState(false);
  const [failed, setFailed] = useState(false);
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  useEffect(() => {
    const container = host.current;
    if (!container) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      // WebGL capability can only be checked against the mounted DOM.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setFailed(true);
      return;
    }
    let disposed = false;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    container.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const environment = pmrem.fromScene(room);
    scene.environment = environment.texture;
    room.dispose();
    pmrem.dispose();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x6f767d, 0.8));
    const light = new THREE.DirectionalLight(0xffffff, 1.2);
    light.position.set(2, 5, 4);
    scene.add(light);
    const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 50);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.minDistance = 2;
    controls.maxDistance = 12;
    controls.maxPolarAngle = Math.PI * 0.85;
    const w = dimensions.widthMm / 1000,
      d = dimensions.depthMm / 1000,
      h = dimensions.heightMm / 1000;
    const spread = exploded ? 0.6 : 0;
    const render = () => {
      if (!disposed) renderer.render(scene, camera);
    };
    reset.current = () => {
      camera.position.set(w * 0.35 + spread, h * 0.8, d * 2.7 + 1 + spread);
      controls.target.set(0, h / 2, 0);
      controls.update();
      render();
    };
    reset.current();
    if (cameraPose.current) {
      camera.position.copy(cameraPose.current.position);
      controls.target.copy(cameraPose.current.target);
      controls.update();
    }
    rotate.current = (direction) => {
      const offset = camera.position.clone().sub(controls.target);
      offset.applyAxisAngle(
        new THREE.Vector3(0, 1, 0),
        (direction * Math.PI) / 8,
      );
      camera.position.copy(controls.target).add(offset);
      controls.update();
      render();
    };
    const materials: THREE.Material[] = [];
    const textures: THREE.Texture[] = [];
    const pick = (code: string) => {
      const g = catalog?.groups.find((g) => g.code === code);
      return g?.options.find((o) => selections[g.id]?.includes(o.id));
    };
    const material = (code: string) => {
      const appearance = materialAppearance(pick(code));
      const m = new THREE.MeshStandardMaterial({
        color: appearance.color,
        metalness: appearance.metalness,
        roughness: appearance.roughness,
      });
      materials.push(m);
      if (appearance.texture) {
        const texture = new THREE.TextureLoader().load(
          appearance.texture,
          (t) => {
            if (disposed) {
              t.dispose();
              return;
            }
            t.colorSpace = THREE.SRGBColorSpace;
            m.map = t;
            m.needsUpdate = true;
            render();
          },
          undefined,
          () => {
            /* Solid finish remains usable offline or after a missing upload. */
          },
        );
        textures.push(texture);
      }
      return m;
    };
    const wall = material("WALL_MATERIAL"),
      floor = material("FLOOR_MARBLE"),
      ceiling = material("CEILING_DESIGN"),
      door = material("DOOR_STYLE");
    if (pick("DOOR_STYLE")?.code === "GLASS_AUTOMATIC") {
      door.transparent = true;
      door.opacity = 0.45;
    }
    const openDoor = door.clone();
    openDoor.transparent = true;
    openDoor.opacity = 0.2;
    openDoor.depthWrite = false;
    materials.push(openDoor);
    const trim = new THREE.MeshStandardMaterial({
      color: "#bcc5cd",
      metalness: 0.85,
      roughness: 0.2,
    });
    materials.push(trim);
    const box = (
      parent: THREE.Object3D,
      size: number[],
      pos: number[],
      mat: THREE.Material,
    ) => {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(...(size as [number, number, number])),
        mat,
      );
      mesh.position.set(...(pos as [number, number, number]));
      parent.add(mesh);
      return mesh;
    };
    box(scene, [w + 0.1, 0.09, d + 0.1], [0, -0.045 - spread / 2, 0], floor);
    // A cutaway ceiling and front make the interior visible; exploded mode shows all parts.
    box(
      scene,
      [w + 0.1, 0.06, exploded ? d : d * 0.22],
      [0, h + spread, exploded ? 0 : -d * 0.39],
      ceiling,
    );
    for (const side of ["BACK", "LEFT", "RIGHT", "FRONT"] as const) {
      const length = side === "BACK" || side === "FRONT" ? w : d;
      const group = new THREE.Group();
      scene.add(group);
      if (side === "BACK") group.position.set(0, 0, -d / 2 - spread);
      if (side === "FRONT")
        group.position.set(exploded ? w * 0.6 : 0, 0, d / 2 + spread);
      if (side === "LEFT") {
        group.position.set(-w / 2 - spread, 0, 0);
        group.rotation.y = -Math.PI / 2;
      }
      if (side === "RIGHT") {
        group.position.set(w / 2 + spread, 0, 0);
        group.rotation.y = -Math.PI / 2;
      }
      const placements = doors
        .filter((door) => door.wall === side)
        .sort((a, b) => a.offsetMm - b.offsetMm);
      let cursor = 0;
      for (const placement of placements) {
        const start = placement.offsetMm / 1000,
          width = placement.widthMm / 1000;
        const height = Math.min(
          (placement.heightMm ?? dimensions.heightMm * 0.9) / 1000,
          h,
        );
        if (side !== "FRONT" || exploded) {
          if (start > cursor)
            box(
              group,
              [start - cursor, h, 0.04],
              [-length / 2 + (start + cursor) / 2, h / 2, 0],
              wall,
            );
          box(
            group,
            [width, h - height, 0.04],
            [-length / 2 + start + width / 2, (h + height) / 2, 0],
            wall,
          );
        }
        // Front doors are parked open in the cutaway to reveal the chosen interior.
        const panelCount =
          pick("DOOR_STYLE")?.code === "TELESCOPIC_SIDE" ? 3 : 2;
        for (let panel = 0; panel < panelCount; panel++) {
          const panelWidth = width / panelCount;
          box(
            group,
            [panelWidth - 0.008, height, 0.035],
            [
              -length / 2 + start + panelWidth * (panel + 0.5),
              height / 2,
              0.025,
            ],
            side === "FRONT" && !exploded ? openDoor : door,
          );
        }
        box(
          group,
          [width + 0.07, 0.045, 0.09],
          [-length / 2 + start + width / 2, height, 0],
          trim,
        );
        cursor = Math.max(cursor, start + width);
      }
      if ((side !== "FRONT" || exploded) && cursor < length)
        box(group, [length - cursor, h, 0.04], [cursor / 2, h / 2, 0], wall);
    }
    if (pick("HANDRAIL"))
      box(
        scene,
        [
          w * 0.8,
          pick("HANDRAIL")?.code === "FLAT_STAINLESS" ? 0.065 : 0.035,
          0.045,
        ],
        [0, h * 0.43, -d / 2 + 0.1 - spread],
        material("HANDRAIL"),
      );
    const mirror = pick("MIRROR");
    if (
      mirror &&
      !doors.some(
        (door) => door.wall === (mirror.code === "SIDE_WALL" ? "LEFT" : "BACK"),
      )
    ) {
      const m = new THREE.MeshStandardMaterial({
        color: "#d9e2e9",
        metalness: 1,
        roughness: 0.06,
      });
      materials.push(m);
      const side = mirror.code === "SIDE_WALL";
      box(
        scene,
        side
          ? [0.015, h * 0.65, d * 0.7]
          : [
              w * 0.75,
              h * (mirror.code === "FULL_BACK_WALL" ? 0.85 : 0.45),
              0.015,
            ],
        side
          ? [-w / 2 + 0.035 - spread, h * 0.57, 0]
          : [0, h * 0.57, -d / 2 + 0.035 - spread],
        m,
      );
    }
    const glow = new THREE.MeshStandardMaterial({
      color: "#fff5db",
      emissive: "#fff0c5",
      emissiveIntensity: 2,
    });
    materials.push(glow);
    const lightCode =
      pick("LIGHTING")?.code ?? pick("CEILING_DESIGN")?.code ?? "";
    if (/STRIP|FRAME/.test(lightCode)) {
      box(
        scene,
        [w * 0.85, 0.014, 0.035],
        [0, h - 0.04 + spread, -d * 0.32],
        glow,
      );
      for (const sign of [-1, 1])
        box(
          scene,
          [0.025, 0.014, d * 0.7],
          [sign * w * 0.43, h - 0.04 + spread, 0],
          glow,
        );
    }
    if (/SPOT/.test(lightCode))
      for (const sign of [-1, 1]) {
        const spot = new THREE.Mesh(
          new THREE.CylinderGeometry(0.045, 0.045, 0.015, 24),
          glow,
        );
        spot.position.set(sign * w * 0.3, h - 0.05 + spread, -d * 0.38);
        scene.add(spot);
      }
    if (pick("CEILING_DESIGN")?.code === "BACKLIT_ACRYLIC")
      box(
        scene,
        [w * 0.85, 0.02, d * 0.2],
        [0, h - 0.045 + spread, -d * 0.38],
        glow,
      );
    if (pick("CEILING_DESIGN")?.code === "WOODEN_SLAT")
      for (let i = 0; i < 7; i++)
        box(
          scene,
          [w / 10, 0.04, d * 0.22],
          [-w * 0.42 + i * w * 0.14, h - 0.035 + spread, -d * 0.39],
          ceiling,
        );

    // Fine panel joints and skirting give the finish a readable physical scale.
    if (!doors.some((door) => door.wall === "BACK")) {
      for (const sign of [-1, 1])
        box(
          scene,
          [0.008, h, 0.006],
          [(sign * w) / 6, h / 2, -d / 2 + 0.025 - spread],
          trim,
        );
      box(scene, [w, 0.065, 0.02], [0, 0.05, -d / 2 + 0.035 - spread], trim);
    }
    const bounds = new THREE.Box3().setFromObject(scene);
    const sphere = bounds.getBoundingSphere(new THREE.Sphere());
    const fit = () => {
      const vertical = THREE.MathUtils.degToRad(camera.fov / 2);
      const horizontal = Math.atan(Math.tan(vertical) * camera.aspect);
      const direction = camera.position
        .clone()
        .sub(controls.target)
        .normalize();
      camera.position.copy(sphere.center).add(direction);
      camera.lookAt(sphere.center);
      const inverse = camera.quaternion.clone().invert();
      let distance = 0;
      for (const x of [bounds.min.x, bounds.max.x])
        for (const y of [bounds.min.y, bounds.max.y])
          for (const z of [bounds.min.z, bounds.max.z]) {
            const corner = new THREE.Vector3(x, y, z)
              .sub(sphere.center)
              .applyQuaternion(inverse);
            distance = Math.max(
              distance,
              corner.z + Math.abs(corner.x) / Math.tan(horizontal),
              corner.z + Math.abs(corner.y) / Math.tan(vertical),
            );
          }
      distance *= 1.12;
      controls.target.copy(sphere.center);
      camera.position.copy(sphere.center).addScaledVector(direction, distance);
      controls.maxDistance = Math.max(12, distance * 1.5);
      controls.update();
    };
    const originalReset = reset.current;
    reset.current = () => {
      originalReset();
      fit();
      render();
    };
    const resize = new ResizeObserver(() => {
      const width = container.clientWidth,
        height = container.clientHeight;
      if (!width || !height) return;
      renderer.setSize(width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      const fitKey = [width, height, w, d, h, exploded].join(":");
      if (lastFit.current !== fitKey) {
        fit();
        lastFit.current = fitKey;
      }
      render();
    });
    resize.observe(container);
    const changed = () => {
      cameraPose.current = {
        position: camera.position.clone(),
        target: controls.target.clone(),
      };
      render();
    };
    controls.addEventListener("change", changed);
    const parts = scene.children.filter(
      (obj) => obj instanceof THREE.Mesh || obj instanceof THREE.Group,
    );
    const targets = parts.map((part) => part.position.clone());
    const starts = parts.map(
      (part, index) =>
        previousParts.current[index]?.clone() ?? part.position.clone(),
    );
    previousParts.current = targets;
    let frame = 0;
    const startTime = performance.now();
    const animate = () => {
      const progress = window.matchMedia("(prefers-reduced-motion: reduce)")
        .matches
        ? 1
        : Math.min((performance.now() - startTime) / 450, 1);
      parts.forEach((part, index) =>
        part.position.lerpVectors(
          starts[index],
          targets[index],
          1 - Math.pow(1 - progress, 3),
        ),
      );
      render();
      if (progress < 1) frame = requestAnimationFrame(animate);
    };
    animate();
    const lost = (event: Event) => {
      event.preventDefault();
      setFailed(true);
    };
    renderer.domElement.addEventListener("webglcontextlost", lost);
    render();
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      resize.disconnect();
      controls.dispose();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) obj.geometry.dispose();
      });
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      environment.dispose();
      renderer.domElement.removeEventListener("webglcontextlost", lost);
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, [dimensions, doors, catalog, selections, exploded]);

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-gradient-to-b from-slate-100 to-stone-200 text-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2 p-4">
        <span className="text-xs font-semibold uppercase tracking-widest">
          {L("استوديو الكابينة", "Cabin studio")} · 3D
        </span>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            aria-pressed={exploded}
            onClick={() => setExploded((v) => !v)}
          >
            {exploded
              ? L("تجميع الكابينة", "Assemble cabin")
              : L("عرض الأجزاء", "Explore parts")}
          </Button>
          <Button size="sm" variant="outline" onClick={() => reset.current()}>
            {L("إعادة العرض", "Reset view")}
          </Button>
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
        <div
          ref={host}
          className="h-[420px] min-w-0 w-full touch-none overflow-hidden sm:h-[540px]"
          role="img"
          aria-label={L(
            "معاينة تفاعلية للكابينة ثلاثية الأبعاد",
            "Interactive 3D cabin preview",
          )}
        />
      )}
      <div className="flex justify-center gap-2 pb-3">
        <Button
          size="sm"
          variant="outline"
          onClick={() => rotate.current(-1)}
          aria-label={L("تدوير لليسار", "Rotate left")}
        >
          ↶
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => rotate.current(1)}
          aria-label={L("تدوير لليمين", "Rotate right")}
        >
          ↷
        </Button>
      </div>
      <div className="space-y-1 px-4 pb-4 text-center text-xs text-slate-600">
        <p>
          {L(
            "اسحب للتدوير · قرّب بإصبعين أو بعجلة الماوس",
            "Drag to rotate · Pinch or scroll to zoom",
          )}
        </p>
        <p>
          {L(
            "عرض توضيحي مقطعي. الخامات والألوان تقريبية.",
            "Cutaway preview. Materials and colors are representative.",
          )}
        </p>
        <p dir="ltr">
          {dimensions.widthMm} × {dimensions.depthMm} × {dimensions.heightMm} mm
        </p>
      </div>
    </div>
  );
}
