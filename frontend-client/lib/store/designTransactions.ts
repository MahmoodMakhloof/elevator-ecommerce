"use client";

/**
 * Multi-part edits applied as ONE undo step: a style theme («ستايلات جاهزة»,
 * «فاجئني») and «خليها مطابقة» (every compliance fix at once) change the
 * selections, the layout and sometimes the size, doors and panel together.
 *
 * Kept outside cabinDesign.store.ts so the store stays the single owner of
 * each field's rules: everything here goes through `checkpoint()`, `setState`
 * and the store's own `reseatCop` / `scheduleQuote`, exactly like an action.
 */
import type { ComplianceFix } from "@/lib/cabin/compliance";
import type { CopPlacement, Dimensions, DoorPlacement } from "@/lib/cabin/geometry";
import {
  designFieldsOf,
  hasDesignChoices,
  normalizeLayout,
  PLACEMENT_KEYS,
  type CabinLayout,
  type LayoutDesign,
} from "@/lib/cabin/layout";
import type { ThemeResult } from "@/lib/cabin/themes";
import { useCabinDesignStore } from "./cabinDesign.store";

export interface DesignTransaction {
  selections?: Record<string, string[]>;
  /** Design-control fields; the fixtures keep following the recommendation unless already placed. */
  design?: LayoutDesign;
  /** A whole layout including placement (the fixtures are then "placed"). */
  layout?: CabinLayout;
  dimensions?: Dimensions;
  doors?: DoorPlacement[];
  cop?: CopPlacement | null;
  ratedLoadKg?: number | null;
}

const KEYS = ["elevatorType", "ratedLoadKg", "dimensions", "doors", "selections", "cop", "modelId", "layout", "layoutPlaced"] as const;
const snap = () => {
  const s = useCabinDesignStore.getState();
  return JSON.stringify(KEYS.map((k) => s[k]));
};

/** Applies `tx` as one undo step. False (and no history entry) when it changes nothing. */
export function applyDesignTransaction(tx: DesignTransaction): boolean {
  const store = useCabinDesignStore;
  const before = store.getState();
  const kept = { past: before.past, future: before.future, edited: before.edited };
  const was = snap();
  before.checkpoint();

  const base: Record<string, unknown> = {};
  if (tx.selections) base.selections = tx.selections;
  if (tx.dimensions) base.dimensions = tx.dimensions;
  if (tx.doors) base.doors = tx.doors;
  if (tx.cop !== undefined) base.cop = tx.cop;
  if (tx.ratedLoadKg !== undefined) base.ratedLoadKg = tx.ratedLoadKg;
  if (Object.keys(base).length) store.setState(base);

  const s = store.getState();
  if (tx.layout) {
    store.setState({ layout: normalizeLayout(tx.layout, s.dimensions), layoutPlaced: true });
  } else if (tx.design) {
    const placed = !!s.layout && s.layoutPlaced;
    const next = normalizeLayout({ ...s.effectiveLayout(), ...tx.design }, s.dimensions);
    const layout = !placed && !hasDesignChoices(next) ? null : next;
    store.setState({ layout, layoutPlaced: layout ? placed : true });
  }

  if (snap() === was) {
    store.setState(kept);
    return false;
  }
  const after = store.getState();
  if (after.selectedDoorId && !after.doors.some((d) => d.id === after.selectedDoorId)) store.setState({ selectedDoorId: null });
  after.reseatCop();
  after.scheduleQuote();
  return true;
}

/** A resolved theme (or «فاجئني»), as one undo step. */
export function applyThemeResult(result: Pick<ThemeResult, "selections" | "design">): boolean {
  return applyDesignTransaction({ selections: result.selections, design: result.design });
}

/** «خليها مطابقة»: every available compliance fix, as one undo step. */
export function applyComplianceFix(fix: ComplianceFix): boolean {
  const s = useCabinDesignStore.getState();
  const catalog = s.catalog;
  let selections = s.selections;
  if (fix.selectOptionIds.length && catalog) {
    selections = { ...selections };
    for (const id of fix.selectOptionIds) {
      const group = catalog.groups.find((g) => g.options.some((o) => o.id === id));
      if (!group) continue;
      const current = selections[group.id] ?? [];
      if (current.includes(id)) continue;
      selections[group.id] = group.selectionMode === "MULTI" ? [...current, id] : [id];
    }
  }
  // Only "place" the fixtures when the fix actually moved one.
  const effective = s.effectiveLayout();
  const moved = PLACEMENT_KEYS.some((k) => JSON.stringify(fix.layout[k]) !== JSON.stringify(effective[k]));
  return applyDesignTransaction({
    selections,
    dimensions: fix.dimensions,
    doors: fix.doors,
    cop: fix.cop,
    ratedLoadKg: fix.ratedLoadKg,
    ...(moved ? { layout: fix.layout } : { design: designFieldsOf(fix.layout) }),
  });
}

/**
 * Ctrl+D: the design on screen becomes a new, unsaved copy (the saved one is
 * left as it was). Not an undo step — nothing about the cabin changes.
 */
export function duplicateDesign(copyLabel: string): string {
  const s = useCabinDesignStore.getState();
  const base = s.designName.trim();
  const name = base ? `${base} (${copyLabel})` : copyLabel;
  useCabinDesignStore.setState({
    designName: name,
    savedDesignId: null,
    savedHash: null,
    edited: true,
    designEpoch: s.designEpoch + 1,
  });
  return name;
}
