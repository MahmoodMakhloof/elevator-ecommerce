"use client";

/**
 * A feature's motion scene as the hero visual of its own page (/tenders,
 * /market, /studio, /technicians, /used, /projects/tool, the price
 * calculator): the same scene as on the home, in the light card frame.
 */
import { MotionScene } from "@/components/motion/MotionScene";
import { useMotionCopy } from "@/lib/i18n/motion";
import type { SceneName } from "@/lib/motion/registry";
import { cn } from "@/lib/utils";

export function FeatureScene({ scene, className }: { scene: Exclude<SceneName, "hero">; className?: string }) {
  const m = useMotionCopy();
  return (
    <div className={cn("overflow-hidden rounded-xl bg-white shadow-2", className)}>
      <MotionScene scene={scene} label={m.features[scene].alt} />
    </div>
  );
}
