"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { apiClient } from "@/lib/api/client";
import type {
  CabinCatalog,
  CabinDesignInput,
  Dimensions,
  DoorPlacement,
  WallId,
} from "@/lib/cabin/types";
import { clampDoorOffset, wallLengthMm } from "@/lib/cabin/geometry";
import { computeClientPrice, type ClientPrice } from "@/lib/cabin/pricing";

const DEFAULT_DIMENSIONS: Dimensions = { widthMm: 1400, depthMm: 1100, heightMm: 2300 };

let doorSeq = 0;
function nextDoorId() {
  doorSeq += 1;
  return `door-${doorSeq}-${doorSeq * 7}`;
}

interface CabinDesignState {
  // selection
  selectedManufacturerId: string | null;
  catalog: CabinCatalog | null;
  catalogLoading: boolean;
  catalogError: string | null;

  // design
  dimensions: Dimensions;
  doors: DoorPlacement[];
  wallMaterialId: string | null;
  ceilingMaterialId: string | null;
  floorOptionId: string | null;
  doorStyleId: string | null;

  // ui-only (not persisted)
  armedWall: WallId | null;
  selectedDoorId: string | null;

  // actions
  setManufacturer: (id: string) => void;
  loadCatalog: (id: string) => Promise<void>;
  setDimensions: (patch: Partial<Dimensions>) => void;
  armWall: (wall: WallId | null) => void;
  addDoorAt: (wall: WallId, offsetMm: number, widthMm?: number) => void;
  moveDoor: (id: string, offsetMm: number) => void;
  setDoorWidth: (id: string, widthMm: number) => void;
  selectDoor: (id: string | null) => void;
  removeDoor: (id: string) => void;
  setMaterial: (slot: "wall" | "ceiling" | "floor", id: string) => void;
  setDoorStyle: (id: string) => void;
  reset: () => void;

  // derived
  getClientPrice: () => ClientPrice;
  buildInput: () => CabinDesignInput;
  validate: () => { ok: boolean; errors: string[] };
}

const DEFAULT_DOOR_WIDTH = 900;

export const useCabinDesignStore = create<CabinDesignState>()(
  persist(
    (set, get) => ({
      selectedManufacturerId: null,
      catalog: null,
      catalogLoading: false,
      catalogError: null,

      dimensions: { ...DEFAULT_DIMENSIONS },
      doors: [],
      wallMaterialId: null,
      ceilingMaterialId: null,
      floorOptionId: null,
      doorStyleId: null,

      armedWall: null,
      selectedDoorId: null,

      setManufacturer: (id) => {
        const prev = get().selectedManufacturerId;
        if (prev && prev !== id) {
          // switching shops invalidates catalog-specific selections
          set({
            selectedManufacturerId: id,
            catalog: null,
            wallMaterialId: null,
            ceilingMaterialId: null,
            floorOptionId: null,
            doorStyleId: null,
          });
        } else {
          set({ selectedManufacturerId: id });
        }
      },

      loadCatalog: async (id) => {
        set({ catalogLoading: true, catalogError: null });
        try {
          const catalog = await apiClient.getCabinCatalog(id);
          // Pick sensible defaults so the preview paints immediately, and
          // validate any persisted selections against the fresh catalog.
          const s = get();
          const pickDefault = (arr: { id: string }[], current: string | null) =>
            current && arr.some((x) => x.id === current) ? current : arr[0]?.id ?? null;
          set({
            catalog,
            catalogLoading: false,
            selectedManufacturerId: id,
            wallMaterialId: pickDefault(catalog.wallMaterials, s.wallMaterialId),
            ceilingMaterialId: pickDefault(catalog.ceilingMaterials, s.ceilingMaterialId),
            floorOptionId: pickDefault(catalog.floorOptions, s.floorOptionId),
            doorStyleId: pickDefault(catalog.doorStyles, s.doorStyleId),
            dimensions: clampDimensions(s.dimensions, catalog),
          });
          // ensure there is at least one door
          if (get().doors.length === 0) {
            get().addDoorAt("FRONT", get().dimensions.widthMm / 2 - DEFAULT_DOOR_WIDTH / 2);
          }
        } catch (e: any) {
          set({ catalogLoading: false, catalogError: e?.response?.data?.message || "Failed to load catalog" });
        }
      },

      setDimensions: (patch) => {
        const { catalog, dimensions, doors } = get();
        const next = clampDimensions({ ...dimensions, ...patch }, catalog);
        // keep doors on their (possibly shorter) walls
        const fixed = doors.map((d) => ({
          ...d,
          offsetMm: clampDoorOffset(d.offsetMm, wallLengthMm(d.wall, next), d.widthMm),
        }));
        set({ dimensions: next, doors: fixed });
      },

      armWall: (wall) => set({ armedWall: wall }),

      addDoorAt: (wall, offsetMm, widthMm = DEFAULT_DOOR_WIDTH) => {
        const { dimensions, doors, doorStyleId } = get();
        const wl = wallLengthMm(wall, dimensions);
        const w = Math.min(widthMm, wl);
        const door: DoorPlacement = {
          id: nextDoorId(),
          wall,
          widthMm: w,
          offsetMm: clampDoorOffset(offsetMm, wl, w),
          heightMm: Math.round(dimensions.heightMm * 0.9),
          doorStyleId: doorStyleId ?? undefined,
        };
        set({ doors: [...doors, door], armedWall: null, selectedDoorId: door.id });
      },

      moveDoor: (id, offsetMm) => {
        const { dimensions, doors } = get();
        set({
          doors: doors.map((d) =>
            d.id === id
              ? { ...d, offsetMm: clampDoorOffset(offsetMm, wallLengthMm(d.wall, dimensions), d.widthMm) }
              : d,
          ),
        });
      },

      setDoorWidth: (id, widthMm) => {
        const { dimensions, doors } = get();
        set({
          doors: doors.map((d) => {
            if (d.id !== id) return d;
            const wl = wallLengthMm(d.wall, dimensions);
            const w = Math.min(Math.max(400, widthMm), wl);
            return { ...d, widthMm: w, offsetMm: clampDoorOffset(d.offsetMm, wl, w) };
          }),
        });
      },

      selectDoor: (id) => set({ selectedDoorId: id }),

      removeDoor: (id) =>
        set((s) => ({
          doors: s.doors.filter((d) => d.id !== id),
          selectedDoorId: s.selectedDoorId === id ? null : s.selectedDoorId,
        })),

      setMaterial: (slot, id) => {
        if (slot === "wall") set({ wallMaterialId: id });
        else if (slot === "ceiling") set({ ceilingMaterialId: id });
        else set({ floorOptionId: id });
      },

      setDoorStyle: (id) =>
        set((s) => ({
          doorStyleId: id,
          // apply to doors that have no explicit override
          doors: s.doors.map((d) => ({ ...d, doorStyleId: id })),
        })),

      reset: () =>
        set({
          dimensions: { ...DEFAULT_DIMENSIONS },
          doors: [],
          wallMaterialId: null,
          ceilingMaterialId: null,
          floorOptionId: null,
          doorStyleId: null,
          armedWall: null,
          selectedDoorId: null,
        }),

      getClientPrice: () => {
        const { catalog } = get();
        const rate = catalog?.manufacturer ? commissionRateFor(catalog) : 0;
        return computeClientPrice(catalog, get().buildInput(), rate);
      },

      buildInput: () => {
        const s = get();
        return {
          widthMm: s.dimensions.widthMm,
          depthMm: s.dimensions.depthMm,
          heightMm: s.dimensions.heightMm,
          wallMaterialId: s.wallMaterialId ?? undefined,
          ceilingMaterialId: s.ceilingMaterialId ?? undefined,
          floorOptionId: s.floorOptionId ?? undefined,
          doorStyleId: s.doorStyleId ?? undefined,
          doorPlacements: s.doors.map(({ id, ...rest }) => rest),
        };
      },

      validate: () => {
        const s = get();
        const errors: string[] = [];
        if (!s.selectedManufacturerId) errors.push("manufacturer");
        if (s.doors.length < 1) errors.push("door");
        if (!s.wallMaterialId) errors.push("wall");
        if (!s.ceilingMaterialId) errors.push("ceiling");
        if (!s.floorOptionId) errors.push("floor");
        if (!s.doorStyleId) errors.push("doorStyle");
        const p = s.catalog?.pricing;
        if (p) {
          const { widthMm, depthMm, heightMm } = s.dimensions;
          if (widthMm < p.minWidthMm || widthMm > p.maxWidthMm) errors.push("width");
          if (depthMm < p.minDepthMm || depthMm > p.maxDepthMm) errors.push("depth");
          if (heightMm < p.minHeightMm || heightMm > p.maxHeightMm) errors.push("height");
        }
        return { ok: errors.length === 0, errors };
      },
    }),
    {
      name: "cabin-design-storage",
      storage: createJSONStorage(() =>
        (typeof window !== "undefined" ? localStorage : undefined) as Storage,
      ),
      partialize: (s) => ({
        selectedManufacturerId: s.selectedManufacturerId,
        dimensions: s.dimensions,
        doors: s.doors,
        wallMaterialId: s.wallMaterialId,
        ceilingMaterialId: s.ceilingMaterialId,
        floorOptionId: s.floorOptionId,
        doorStyleId: s.doorStyleId,
      }),
    },
  ),
);

function clampDimensions(d: Dimensions, catalog: CabinCatalog | null): Dimensions {
  const p = catalog?.pricing;
  if (!p) return d;
  const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
  return {
    widthMm: clamp(d.widthMm, p.minWidthMm, p.maxWidthMm),
    depthMm: clamp(d.depthMm, p.minDepthMm, p.maxDepthMm),
    heightMm: clamp(d.heightMm, p.minHeightMm, p.maxHeightMm),
  };
}

/**
 * The client doesn't know the manufacturer's exact commission rate; the live
 * price is an estimate and the server is authoritative. We surface the
 * manufacturer price prominently and treat markup as 0 here unless the catalog
 * later exposes a rate. (Server adds the real markup on submit.)
 */
function commissionRateFor(_catalog: CabinCatalog): number {
  return 0;
}
