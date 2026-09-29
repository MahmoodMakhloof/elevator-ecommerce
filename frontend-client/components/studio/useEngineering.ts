"use client";

import { useMemo } from "react";
import { evaluateDesign, type EngineeringSummary } from "@/lib/cabin/engineering";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";

/**
 * EN 81-20 advisory checks for the design in the store, plus the fixture
 * placement rules (a mirror over a door, a handrail with no room…), recomputed
 * only when an input changes. A placement error blocks ordering like any other.
 */
export function useEngineering(): EngineeringSummary {
  const elevatorType = useCabinDesignStore((s) => s.elevatorType);
  const dimensions = useCabinDesignStore((s) => s.dimensions);
  const ratedLoadKg = useCabinDesignStore((s) => s.ratedLoadKg);
  const doors = useCabinDesignStore((s) => s.doors);
  const cop = useCabinDesignStore((s) => s.cop);
  const layout = useCabinDesignStore((s) => s.layout);
  const selections = useCabinDesignStore((s) => s.selections);
  const catalog = useCabinDesignStore((s) => s.catalog);
  // profile() returns an entry of `profiles` (or the fallback constant): a stable reference.
  const profile = useCabinDesignStore((s) => s.profile());

  return useMemo(() => {
    const summary = evaluateDesign({
      elevatorType,
      widthMm: dimensions.widthMm,
      depthMm: dimensions.depthMm,
      heightMm: dimensions.heightMm,
      ratedLoadKg,
      doors,
      profile,
    });
    const placement = useCabinDesignStore.getState().layoutIssues();
    if (!placement.length) return summary;
    const checks = [
      ...summary.checks.filter((c) => c.code !== "OK"),
      ...placement.map((i) => ({ level: i.level, code: `LAYOUT_${i.code}`, message: i.message })),
    ];
    const worst = checks.some((c) => c.level === "error") ? "error" : checks.some((c) => c.level === "warning") ? "warning" : "ok";
    return { ...summary, checks, worst };
    // The layout rules read doors, the panel, chosen fixtures and the layout itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elevatorType, dimensions, ratedLoadKg, doors, profile, cop, layout, selections, catalog]);
}
