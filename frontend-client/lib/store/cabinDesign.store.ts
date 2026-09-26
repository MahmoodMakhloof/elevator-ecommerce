"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { apiClient } from "@/lib/api/client";
import type {
  CabinCatalog,
  CabinDesignInput,
  CabinModel,
  CabinQuote,
  Dimensions,
  DoorPlacement,
  WallId,
} from "@/lib/cabin/types";
import {
  copRange,
  copSlot,
  COP_WIDTH_MM,
  defaultCopPlacement,
  doorRange,
  findDoorSlot,
  fitCop,
  fitDoors,
  MIN_DOOR_WIDTH_MM,
  wallLengthMm,
  type CopPlacement,
} from "@/lib/cabin/geometry";

/**
 * The cabin the customer is designing.
 *
 * Two things changed when the platform took ownership of the catalog:
 *
 *  - There is one catalog, not one per factory. The customer designs first and
 *    never picks a manufacturer; the system assigns one after the order is paid.
 *  - The price cannot be computed here. It depends on what every eligible factory
 *    charges, which the customer must never see, so the price always comes from
 *    the server — debounced while designing, authoritative on submit.
 */

const DEFAULT_DIMENSIONS: Dimensions = {
  widthMm: 1400,
  depthMm: 1100,
  heightMm: 2300,
};
export const DEFAULT_DOOR_WIDTH = 900;

/**
 * Slider bounds for the configurator. Each factory has its own buildable range;
 * the server excludes any that cannot fit the design and says so, so these are
 * generous UI limits rather than a promise.
 */
export const DIMENSION_LIMITS = {
  minWidthMm: 800,
  maxWidthMm: 2500,
  minDepthMm: 800,
  maxDepthMm: 3000,
  minHeightMm: 2000,
  maxHeightMm: 3000,
};

/** How long to wait after the last edit before asking the server for a price. */
const QUOTE_DEBOUNCE_MS = 600;

let doorSeq = 0;
function nextDoorId() {
  // Persisted doors survive reloads, so a process-local counter alone can collide.
  doorSeq += 1;
  return `door-${Date.now()}-${doorSeq}-${Math.random().toString(36).slice(2, 9)}`;
}

let quoteTimer: ReturnType<typeof setTimeout> | null = null;
/** Guards against a slow earlier request overwriting a newer answer. */
let quoteRun = 0;

interface CabinDesignState {
  catalog: CabinCatalog | null;
  catalogLoading: boolean;
  catalogError: string | null;

  models: CabinModel[] | null;
  modelId: string | null;

  dimensions: Dimensions;
  doors: DoorPlacement[];
  /** groupId -> selected optionIds. MULTI groups may hold more than one. */
  selections: Record<string, string[]>;
  /**
   * Where the control panel sits. Always kept buildable: every door or size
   * change re-seats it (see `fitCop`), so it is null only with no door.
   */
  cop: CopPlacement | null;

  quote: CabinQuote | null;
  quoteLoading: boolean;
  /** Why the design cannot be built — names the choice to change. */
  quoteError: string | null;

  armedWall: WallId | null;
  selectedDoorId: string | null;

  loadCatalog: () => Promise<void>;
  loadModels: () => Promise<void>;
  applyModel: (model: CabinModel) => void;
  startFromScratch: () => void;
  setDimensions: (patch: Partial<Dimensions>) => void;
  armWall: (wall: WallId | null) => void;
  /** Places a door as near `offsetMm` as the wall allows; false when it is full. */
  addDoorAt: (wall: WallId, offsetMm: number, widthMm?: number) => boolean;
  /** Adds a door in the most central free spot of a wall. */
  addDoor: (wall: WallId) => boolean;
  moveDoor: (id: string, offsetMm: number) => void;
  setDoorWall: (id: string, wall: WallId) => boolean;
  setDoorWidth: (id: string, widthMm: number) => void;
  selectDoor: (id: string | null) => void;
  removeDoor: (id: string) => void;
  toggleOption: (groupId: string, optionId: string) => void;
  /** Moves the panel to another wall, as central as it fits; false when that wall is full. */
  setCopWall: (wall: WallId) => boolean;
  moveCop: (offsetMm: number) => void;
  /** Puts the panel back in the usual spot beside the first door. */
  resetCop: () => void;
  /** Re-seat the panel after the doors or the cabin changed. */
  reseatCop: () => void;
  reset: () => void;

  refreshQuote: () => Promise<void>;
  scheduleQuote: () => void;
  selectedOptionIds: () => string[];
  optionIdFor: (groupCode: string) => string | null;
  buildInput: () => CabinDesignInput;
  validate: () => { ok: boolean; missingGroups: string[] };
}

export const useCabinDesignStore = create<CabinDesignState>()(
  persist(
    (set, get) => ({
      catalog: null,
      catalogLoading: false,
      catalogError: null,

      models: null,
      modelId: null,

      dimensions: { ...DEFAULT_DIMENSIONS },
      doors: [],
      selections: {},
      cop: null,

      quote: null,
      quoteLoading: false,
      quoteError: null,

      armedWall: null,
      selectedDoorId: null,

      loadCatalog: async () => {
        set({ catalogLoading: true, catalogError: null });
        try {
          const catalog = await apiClient.getCabinCatalog();

          // Drop any persisted selection that is no longer in the catalog, and
          // preselect the first option of each required group so the preview has
          // something to paint immediately.
          const valid: Record<string, string[]> = {};
          const previous = get().selections;
          for (const group of catalog.groups) {
            const available = new Set(group.options.map((o) => o.id));
            const kept = (previous[group.id] ?? []).filter((id) =>
              available.has(id),
            );
            if (kept.length) valid[group.id] = kept;
            else if (group.isRequired && group.options[0])
              valid[group.id] = [group.options[0].id];
          }

          set({ catalog, catalogLoading: false, selections: valid });

          if (get().doors.length === 0) {
            get().addDoorAt(
              "FRONT",
              get().dimensions.widthMm / 2 - DEFAULT_DOOR_WIDTH / 2,
            );
          }
          // A design saved before the panel existed comes back without one.
          get().reseatCop();
          get().scheduleQuote();
        } catch (e: any) {
          set({
            catalogLoading: false,
            catalogError:
              e?.response?.data?.message || "Failed to load the catalog",
          });
        }
      },

      loadModels: async () => {
        try {
          set({ models: await apiClient.getCabinModels() });
        } catch {
          // Models are a convenience, not a requirement — a customer can always
          // design from scratch, so a failure here must not block the flow.
          set({ models: [] });
        }
      },

      applyModel: (model) => {
        const selections: Record<string, string[]> = {};
        const groupOf = new Map(
          (get().catalog?.groups ?? []).flatMap((g) =>
            g.options.map((o) => [o.id, g.id] as const),
          ),
        );
        for (const { optionId } of model.modelOptions ?? []) {
          const groupId = groupOf.get(optionId);
          if (!groupId) continue;
          selections[groupId] = [...(selections[groupId] ?? []), optionId];
        }

        const dimensions: Dimensions = {
          widthMm: model.widthMm,
          depthMm: model.depthMm,
          heightMm: model.heightMm,
        };

        set({
          modelId: model.id,
          dimensions,
          selections,
          doors: fitDoors(
            (model.defaultDoorPlacements ?? []).map((d) => ({
              ...d,
              id: nextDoorId(),
            })),
            clampDimensions(dimensions),
          ),
          selectedDoorId: null,
          armedWall: null,
          cop: null,
        });

        if (get().doors.length === 0) {
          get().addDoorAt(
            "FRONT",
            dimensions.widthMm / 2 - DEFAULT_DOOR_WIDTH / 2,
          );
        }
        get().reseatCop();
        get().scheduleQuote();
      },

      startFromScratch: () => {
        get().reset();
        const selections = Object.fromEntries(
          (get().catalog?.groups ?? [])
            .filter((group) => group.isRequired && group.options.length)
            .map((group) => [group.id, [group.options[0].id]]),
        );
        set({ modelId: null, selections });
        get().addDoorAt(
          "FRONT",
          DEFAULT_DIMENSIONS.widthMm / 2 - DEFAULT_DOOR_WIDTH / 2,
        );
      },

      setDimensions: (patch) => {
        const { dimensions, doors } = get();
        const next = clampDimensions({ ...dimensions, ...patch });
        // Keep doors on their (possibly shorter) walls, without overlapping.
        const fixed = fitDoors(doors, next);
        set({
          dimensions: next,
          doors: fixed,
          selectedDoorId: fixed.some((d) => d.id === get().selectedDoorId)
            ? get().selectedDoorId
            : null,
        });
        get().reseatCop();
        get().scheduleQuote();
      },

      armWall: (wall) => set({ armedWall: wall }),

      addDoorAt: (wall, offsetMm, widthMm = DEFAULT_DOOR_WIDTH) => {
        const { dimensions, doors } = get();
        const slot = findDoorSlot(
          wall,
          offsetMm + widthMm / 2,
          widthMm,
          doors,
          dimensions,
        );
        if (!slot) return false;
        const door: DoorPlacement = {
          id: nextDoorId(),
          wall,
          ...slot,
          heightMm: Math.round(dimensions.heightMm * 0.9),
        };
        set({
          doors: [...doors, door],
          armedWall: null,
          selectedDoorId: door.id,
        });
        get().reseatCop();
        get().scheduleQuote();
        return true;
      },

      addDoor: (wall) =>
        get().addDoorAt(
          wall,
          wallLengthMm(wall, get().dimensions) / 2 - DEFAULT_DOOR_WIDTH / 2,
        ),

      moveDoor: (id, offsetMm) => {
        const { dimensions, doors } = get();
        set({
          doors: doors.map((d) => {
            if (d.id !== id) return d;
            // Slide within the free span only: a door never jumps over another.
            const [start, end] = doorRange(d, doors, dimensions);
            const next = Math.round(
              Math.min(Math.max(offsetMm, start), end - d.widthMm),
            );
            return { ...d, offsetMm: Math.max(start, next) };
          }),
        });
        get().reseatCop();
        get().scheduleQuote(); // Server validation also depends on placement.
      },

      setDoorWall: (id, wall) => {
        const { dimensions, doors } = get();
        const door = doors.find((d) => d.id === id);
        if (!door || door.wall === wall) return !!door;
        const slot = findDoorSlot(
          wall,
          wallLengthMm(wall, dimensions) / 2,
          door.widthMm,
          doors,
          dimensions,
          id,
        );
        if (!slot) return false;
        set({
          doors: doors.map((d) => (d.id === id ? { ...d, wall, ...slot } : d)),
          selectedDoorId: id,
        });
        get().reseatCop();
        get().scheduleQuote();
        return true;
      },

      setDoorWidth: (id, widthMm) => {
        const { dimensions, doors } = get();
        set({
          doors: doors.map((d) => {
            if (d.id !== id) return d;
            const [start, end] = doorRange(d, doors, dimensions);
            const w = Math.round(
              Math.min(
                Math.max(
                  MIN_DOOR_WIDTH_MM,
                  Number.isFinite(widthMm) ? widthMm : MIN_DOOR_WIDTH_MM,
                ),
                end - start,
              ),
            );
            // Grow around the door's centre, then keep it inside its span.
            const centred = d.offsetMm + (d.widthMm - w) / 2;
            return {
              ...d,
              widthMm: w,
              offsetMm: Math.round(Math.min(Math.max(centred, start), end - w)),
            };
          }),
        });
        get().reseatCop();
        get().scheduleQuote();
      },

      selectDoor: (id) => set({ selectedDoorId: id }),

      removeDoor: (id) => {
        set((s) => ({
          doors: s.doors.filter((d) => d.id !== id),
          selectedDoorId: s.selectedDoorId === id ? null : s.selectedDoorId,
        }));
        get().reseatCop();
        get().scheduleQuote();
      },

      toggleOption: (groupId, optionId) => {
        const group = get().catalog?.groups.find((g) => g.id === groupId);
        const multi = group?.selectionMode === "MULTI";

        set((s) => {
          const current = s.selections[groupId] ?? [];
          let next: string[];
          if (multi) {
            next = current.includes(optionId)
              ? current.filter((id) => id !== optionId)
              : [...current, optionId];
          } else {
            // A required single-choice group must keep its selection: tapping the
            // chosen option again would otherwise silently invalidate the design.
            next =
              current.includes(optionId) && !group?.isRequired
                ? []
                : [optionId];
          }
          return { selections: { ...s.selections, [groupId]: next } };
        });
        get().scheduleQuote();
      },

      setCopWall: (wall) => {
        const { cop, doors, dimensions } = get();
        if (cop?.wall === wall) return true;
        const slot = copSlot(wall, wallLengthMm(wall, dimensions) / 2, doors, dimensions);
        if (!slot) return false;
        set({ cop: slot });
        return true;
      },

      moveCop: (offsetMm) => {
        const { cop, doors, dimensions } = get();
        if (!cop) return;
        const range = copRange(cop, doors, dimensions);
        if (!range) return;
        const next = Math.min(Math.max(offsetMm, range[0]), range[1] - COP_WIDTH_MM);
        set({ cop: { ...cop, offsetMm: Math.round(next) } });
      },

      resetCop: () => {
        const { doors, dimensions } = get();
        set({ cop: defaultCopPlacement(doors, dimensions) });
      },

      reseatCop: () => {
        const { cop, doors, dimensions } = get();
        set({ cop: fitCop(cop, doors, dimensions) });
      },

      reset: () => {
        if (quoteTimer) clearTimeout(quoteTimer);
        quoteRun += 1;
        set({
          modelId: null,
          dimensions: { ...DEFAULT_DIMENSIONS },
          doors: [],
          selections: {},
          cop: null,
          quote: null,
          quoteError: null,
          quoteLoading: false,
          armedWall: null,
          selectedDoorId: null,
        });
      },

      /** Coalesce rapid edits into one request. */
      scheduleQuote: () => {
        if (quoteTimer) clearTimeout(quoteTimer);
        quoteRun += 1;
        set({
          quote: null,
          quoteError: null,
          quoteLoading: get().validate().ok,
        });
        quoteTimer = setTimeout(
          () => void get().refreshQuote(),
          QUOTE_DEBOUNCE_MS,
        );
      },

      refreshQuote: async () => {
        const { ok } = get().validate();
        if (!ok) {
          set({ quote: null, quoteError: null, quoteLoading: false });
          return;
        }

        const run = ++quoteRun;
        set({ quoteLoading: true, quoteError: null });
        try {
          const quote = await apiClient.quoteCabin(get().buildInput());
          if (run !== quoteRun) return; // a newer edit already asked
          set({ quote, quoteLoading: false, quoteError: null });
        } catch (e: any) {
          if (run !== quoteRun) return;
          // A 422 names the choice that no factory can build — show it verbatim,
          // it is the only thing that tells the customer what to change.
          set({
            quote: null,
            quoteLoading: false,
            quoteError:
              e?.response?.data?.message || "We could not price this design",
          });
        }
      },

      selectedOptionIds: () => Object.values(get().selections).flat(),

      /** The option chosen in a group, by the group's stable code. */
      optionIdFor: (groupCode) => {
        const group = get().catalog?.groups.find((g) => g.code === groupCode);
        if (!group) return null;
        return get().selections[group.id]?.[0] ?? null;
      },

      buildInput: () => {
        const s = get();
        return {
          widthMm: s.dimensions.widthMm,
          depthMm: s.dimensions.depthMm,
          heightMm: s.dimensions.heightMm,
          doorPlacements: s.doors.map(({ id, ...rest }) => rest),
          ...(s.cop ? { copPlacement: s.cop } : {}),
          optionIds: s.selectedOptionIds(),
          ...(s.modelId ? { modelId: s.modelId } : {}),
        };
      },

      validate: () => {
        const s = get();
        const missingGroups = (s.catalog?.groups ?? [])
          .filter((g) => g.isRequired && !s.selections[g.id]?.length)
          .map((g) => g.id);
        return {
          ok: !!s.catalog && s.doors.length >= 1 && missingGroups.length === 0,
          missingGroups,
        };
      },
    }),
    {
      name: "cabin-design-storage",
      storage: createJSONStorage(() => ({
        getItem: (key) => {
          try {
            return typeof window === "undefined"
              ? null
              : localStorage.getItem(key);
          } catch {
            return null;
          }
        },
        setItem: (key, value) => {
          try {
            if (typeof window !== "undefined") localStorage.setItem(key, value);
          } catch {
            /* Private browsing or storage quota: keep the in-memory design. */
          }
        },
        removeItem: (key) => {
          try {
            if (typeof window !== "undefined") localStorage.removeItem(key);
          } catch {
            /* Storage may be disabled. */
          }
        },
      })),
      // The catalog and the quote are server truth — persisting either would show
      // a stale price after a catalog or price-book change.
      partialize: (s) => ({
        modelId: s.modelId,
        dimensions: s.dimensions,
        doors: s.doors,
        selections: s.selections,
        cop: s.cop,
      }),
    },
  ),
);

function clampDimensions(d: Dimensions): Dimensions {
  const clamp = (v: number, lo: number, hi: number) =>
    Math.min(Math.max(Number.isFinite(v) ? Math.round(v) : lo, lo), hi);
  return {
    widthMm: clamp(
      d.widthMm,
      DIMENSION_LIMITS.minWidthMm,
      DIMENSION_LIMITS.maxWidthMm,
    ),
    depthMm: clamp(
      d.depthMm,
      DIMENSION_LIMITS.minDepthMm,
      DIMENSION_LIMITS.maxDepthMm,
    ),
    heightMm: clamp(
      d.heightMm,
      DIMENSION_LIMITS.minHeightMm,
      DIMENSION_LIMITS.maxHeightMm,
    ),
  };
}
