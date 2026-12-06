"use client";

/**
 * One feature scene (approved motion prototype, 2026-12-06), lazy and polite:
 *  - the box is reserved from the server HTML (aspect ratio of the stage), so
 *    nothing shifts and the scene never competes with the LCP;
 *  - the scene's code (and the shared engine) is imported only when the box
 *    comes within 400px of the viewport;
 *  - it plays when 25% of it is visible and stops offscreen or in a hidden
 *    tab (each start replays from the beginning);
 *  - replay: the button (shown on hover/focus, always on touch screens) or a
 *    tap on the scene;
 *  - prefers-reduced-motion: the final key frame, drawn once, no loops.
 * The drawing is aria-hidden; `label` describes it for screen readers.
 */
import { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import type { SceneHandle } from "@/lib/motion/engine";
import { COMPACT_QUERY, SCENE_COMPACT, SCENE_SIZE, loadScene, type SceneName } from "@/lib/motion/registry";
import { useMotionCopy } from "@/lib/i18n/motion";
import { cn } from "@/lib/utils";

/** Wide 960×460, phones 420×790 (SCENE_COMPACT; the class strings stay literal for Tailwind). */
const TENDERS_BOX = "aspect-[960/460] max-sm:aspect-[420/790]";

export function MotionScene({
  scene,
  label,
  tone = "light",
  className,
}: {
  scene: SceneName;
  /** What the animation shows (screen readers). */
  label: string;
  /** "ink": drawn on the navy surface (the power network). */
  tone?: "light" | "ink";
  className?: string;
}) {
  const m = useMotionCopy();
  const box = useRef<HTMLDivElement>(null);
  const handle = useRef<SceneHandle | null>(null);
  const [near, setNear] = useState(false);
  const [ready, setReady] = useState(false);
  const [w, h] = SCENE_SIZE[scene];
  const rtl = m.locale === "ar";

  // 1. Load when close to the viewport.
  useEffect(() => {
    const node = box.current;
    if (!node || near) return;
    if (typeof IntersectionObserver === "undefined") {
      setNear(true);
      return;
    }
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setNear(true), { rootMargin: "400px 0px" });
    io.observe(node);
    return () => io.disconnect();
  }, [near]);

  // 2. Mount, then play only while ≥ 25% visible and the tab is shown.
  useEffect(() => {
    const node = box.current;
    if (!near || !node) return;
    let alive = true;
    let visible = false;
    let io: IntersectionObserver | null = null;
    const rmq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      const hd = handle.current;
      if (!hd) return;
      if (rmq.matches) hd.start(); // final frame, drawn once
      else if (visible && !document.hidden) hd.start();
      else hd.stop();
    };
    const onVis = () => sync();
    const onRm = () => {
      handle.current?.setStill(rmq.matches);
      sync();
    };
    loadScene(scene)
      .then(({ create, mount }) => {
        if (!alive || !box.current) return;
        const compact = !!SCENE_COMPACT[scene] && window.matchMedia(COMPACT_QUERY).matches;
        handle.current = mount(box.current, create(rtl ? "ar" : "en", compact), { still: rmq.matches, rtl });
        io = new IntersectionObserver(
          (es) => {
            visible = es[es.length - 1].intersectionRatio >= 0.25;
            sync();
          },
          { threshold: [0, 0.25] },
        );
        io.observe(box.current);
        setReady(true);
        sync();
      })
      .catch(() => undefined); // a failed chunk leaves the reserved box empty, never an error
    document.addEventListener("visibilitychange", onVis);
    rmq.addEventListener?.("change", onRm);
    return () => {
      alive = false;
      io?.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      rmq.removeEventListener?.("change", onRm);
      handle.current?.destroy();
      handle.current = null;
      setReady(false);
    };
  }, [near, scene, rtl]);

  const replay = () => handle.current?.replay();

  return (
    <div
      className={cn("mx relative w-full overflow-hidden", tone === "ink" && "ink", scene === "tenders" && TENDERS_BOX, className)}
      dir={rtl ? "rtl" : "ltr"}
      style={SCENE_COMPACT[scene] ? undefined : { aspectRatio: `${w} / ${h}` }}
    >
      {/* The drawing (stage) is inserted here by the engine. Tapping it replays. */}
      <div ref={box} role="img" aria-label={label} className="absolute inset-0" onClick={replay} />
      {ready ? (
        <button type="button" className="mx-replay" aria-label={m.replay} onClick={replay}>
          <RotateCcw aria-hidden className="size-[18px]" strokeWidth={1.75} />
        </button>
      ) : null}
    </div>
  );
}
