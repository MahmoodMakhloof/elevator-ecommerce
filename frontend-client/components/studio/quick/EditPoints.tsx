"use client";

import { useEffect, useMemo, useRef } from "react";
import { editPoints } from "@/lib/cabin/quick-parts";
import { useStudioText } from "@/lib/cabin/studio-i18n";
import { useStudioBridge } from "@/lib/cabin/three/studio-bridge";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { useStudioUiStore } from "@/lib/store/studioUi.store";
import { cn } from "@/lib/utils";
import { fill } from "../tools";
import { dotPositions } from "./dots";
import { usePartName } from "./partName";

/**
 * The edit points: one small button on each part of the cabin, following the camera. They show what can be
 * tapped, and give the keyboard and screen readers the same way in as a finger on the model. The pointer goes
 * through them to the canvas, which knows where they are (./dots), so turning the cabin or dragging a part can
 * start on one. Placed straight on the elements each frame (no React render while the cabin turns).
 */
export function EditPoints({ onPick }: { onPick: (key: string) => void }) {
  const t = useStudioText();
  const studio = useStudioBridge();
  const nameOf = usePartName();
  const selected = useStudioUiStore((s) => s.quick?.key ?? null);
  const dimensions = useCabinDesignStore((s) => s.dimensions);
  const doors = useCabinDesignStore((s) => s.doors);
  const cop = useCabinDesignStore((s) => s.cop);
  const layout = useCabinDesignStore((s) => s.layout);
  const selections = useCabinDesignStore((s) => s.selections);
  const catalog = useCabinDesignStore((s) => s.catalog);
  const points = useMemo(
    () => editPoints({ dimensions, doors, cop, layout: useCabinDesignStore.getState().drawnLayout() }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dimensions, doors, cop, layout, selections, catalog],
  );
  const refs = useRef(new Map<string, HTMLButtonElement>());

  useEffect(() => {
    if (!studio) return;
    const v = studio.camera.position.clone();
    const place = () => {
      const { clientWidth: w, clientHeight: h } = studio.renderer.domElement;
      const view = studio.view();
      const eye = studio.camera.position;
      for (const p of points) {
        const el = refs.current.get(p.key);
        if (!el) continue;
        v.set(...p.at);
        const part = studio.parts.get(p.wall ?? p.key);
        if (part) v.add(part.group.position);
        // Outside, a wall between the eye and the car is see-through: its parts belong to the far side.
        const facing =
          !view.inside &&
          !view.exploded &&
          !!p.wall &&
          (p.wall === "FRONT" ? eye.z > studio.size.d / 2 : p.wall === "BACK" ? eye.z < -studio.size.d / 2 : p.wall === "LEFT" ? eye.x < -studio.size.w / 2 : eye.x > studio.size.w / 2);
        // A door is what the eye looks through: it keeps its point from both sides.
        const hidden = (facing && !p.key.startsWith("DOOR:")) || studio.ext.takeover;
        v.project(studio.camera);
        const off = hidden || v.z > 1 || Math.abs(v.x) > 0.97 || Math.abs(v.y) > 0.97;
        el.style.visibility = off ? "hidden" : "visible";
        if (off) dotPositions.delete(p.key);
        else {
          const at = { x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h };
          dotPositions.set(p.key, at);
          el.style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, -50%)`;
        }
      }
    };
    studio.ext.beforeRender.add(place);
    studio.requestRender();
    return () => {
      studio.ext.beforeRender.delete(place);
      dotPositions.clear();
    };
  }, [studio, points]);

  if (!studio) return null;
  return (
    <div role="group" aria-label={t("quick.dots")} dir="ltr" data-edit-points className="pointer-events-none absolute inset-0 overflow-hidden">
      {points.map((p) => {
        const on = selected === p.key;
        return (
          <button
            key={p.key}
            ref={(el) => {
              if (el) refs.current.set(p.key, el);
              else refs.current.delete(p.key);
            }}
            type="button"
            data-part={p.key}
            aria-pressed={on}
            aria-label={fill(t("quick.edit"), { part: nameOf(p.key) })}
            onClick={() => onPick(p.key)}
            style={{ visibility: "hidden" }}
            className="group absolute left-0 top-0 grid size-11 place-items-center rounded-full outline-none"
          >
            <span
              aria-hidden
              className={cn(
                "grid place-items-center rounded-full border-2 border-card shadow-2 transition-[width,height,background-color] duration-150 group-focus-visible:ring-2 group-focus-visible:ring-ring",
                on ? "size-6 bg-primary" : "size-4 bg-primary/75",
              )}
            >
              <span className="size-1.5 rounded-full bg-card" />
            </span>
          </button>
        );
      })}
    </div>
  );
}
