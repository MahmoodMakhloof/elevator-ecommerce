"use client";

import { useMemo } from "react";
import { evaluateDesign, type EngineeringSummary } from "@/lib/cabin/engineering";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";

/** EN 81-20 advisory checks for the design in the store, recomputed only when an input changes. */
export function useEngineering(): EngineeringSummary {
  const elevatorType = useCabinDesignStore((s) => s.elevatorType);
  const dimensions = useCabinDesignStore((s) => s.dimensions);
  const ratedLoadKg = useCabinDesignStore((s) => s.ratedLoadKg);
  const doors = useCabinDesignStore((s) => s.doors);
  // profile() returns an entry of `profiles` (or the fallback constant): a stable reference.
  const profile = useCabinDesignStore((s) => s.profile());

  return useMemo(
    () =>
      evaluateDesign({
        elevatorType,
        widthMm: dimensions.widthMm,
        depthMm: dimensions.depthMm,
        heightMm: dimensions.heightMm,
        ratedLoadKg,
        doors,
        profile,
      }),
    [elevatorType, dimensions, ratedLoadKg, doors, profile],
  );
}
