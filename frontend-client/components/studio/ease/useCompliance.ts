"use client";

import { useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import { checkCompliance, fixCompliance, type ComplianceCheck, type ComplianceInput } from "@/lib/cabin/compliance";
import { groupForSlot, pickBySlot } from "@/lib/cabin/slots";
import { swatchColor } from "@/lib/cabin/swatch";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { applyComplianceFix } from "@/lib/store/designTransactions";
import { useStudioEaseStore } from "@/lib/store/studioEase.store";

/** The compliance input for the design in the store, read once (outside React). */
export function complianceInput(accessible: boolean): ComplianceInput {
  const s = useCabinDesignStore.getState();
  const ctx = s.layoutContext();
  const floor = pickBySlot(s.catalog, s.selections, "FLOOR");
  const wall = pickBySlot(s.catalog, s.selections, "WALL");
  return {
    elevatorType: s.elevatorType,
    dimensions: s.dimensions,
    doors: s.doors,
    cop: s.cop,
    layout: s.effectiveLayout(),
    ratedLoadKg: s.ratedLoadKg,
    accessible,
    hasHandrail: ctx.hasHandrail,
    hasMirror: ctx.hasMirror,
    limits: s.limits(),
    profile: s.profile(),
    floorHex: floor ? swatchColor(floor) : null,
    wallHex: wall ? swatchColor(wall) : null,
    handrailOptionId: groupForSlot(s.catalog, "HANDRAIL")?.options[0]?.id ?? null,
    mirrorOptionId: groupForSlot(s.catalog, "MIRROR")?.options[0]?.id ?? null,
  };
}

/** Every compliance check for the design in the store, recomputed when it changes. */
export function useCompliance(): ComplianceCheck[] {
  const accessible = useStudioEaseStore((s) => s.accessible);
  const deps = useCabinDesignStore(
    useShallow((s) => [s.elevatorType, s.dimensions, s.doors, s.cop, s.layout, s.layoutPlaced, s.selections, s.catalog, s.ratedLoadKg, s.profiles]),
  );
  return useMemo(
    () => checkCompliance(complianceInput(accessible)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [accessible, ...deps],
  );
}

/** «خليها مطابقة»: applies every available fix as one undo step; returns how many rules it fixed. */
export function makeCompliant(): number {
  const accessible = useStudioEaseStore.getState().accessible;
  const fix = fixCompliance(complianceInput(accessible));
  if (!fix.fixed.length) return 0;
  applyComplianceFix(fix);
  return fix.fixed.length;
}
