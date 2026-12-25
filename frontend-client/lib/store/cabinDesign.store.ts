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
  DoorOpening,
  DoorPlacement,
  ElevatorType,
  ElevatorTypeProfile,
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
  wallLengthMm,
  type CopPlacement,
} from "@/lib/cabin/geometry";
import {
  designFieldsOf,
  glassWalls,
  hasDesignChoices,
  LIGHTING_DEFAULT,
  normalizeLayout,
  NO_TREATMENT,
  PLACEMENT_KEYS,
  recommendedLayout,
  SPLIT_DEFAULT_MM,
  validateLayout,
  wallTreatment,
  type CabinLayout,
  type CopDetails,
  type LayoutContext,
  type LayoutDesign,
  type LayoutIssue,
  type LightingSpec,
  type WallSplit,
  type WallTreatment,
} from "@/lib/cabin/layout";
import { groupForSlot } from "@/lib/cabin/slots";
import {
  CEILING_DEFAULT,
  CAR_DOOR_DEFAULT,
  CORNERS_DEFAULT,
  FEATURE_PANELS_MAX,
  featurePanelsOf,
  FLOOR_DEFAULT,
  fullHeightMirror,
  HANDRAIL_STYLE_DEFAULT,
  LANDING_DEFAULT,
  MIRROR_STYLE_DEFAULT,
  MIRRORS_MAX,
  STRIP_MIRROR_MM,
  type CarDoorSpec,
  type CeilingSpec,
  type CornerSpec,
  type FloorSpec,
  type HandrailStyle,
  type LandingSpec,
  type MirrorShape,
  type MirrorStyle,
  type WallPanels,
  type WallRail,
} from "@/lib/cabin/layout-pro";
import type { FeaturePanelPlacement, MirrorPlacement } from "@/lib/cabin/layout";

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

/**
 * What each kind of lift allows, copied verbatim from the backend
 * (backend/src/cabin/elevator-types.ts). Used only until GET /cabin/elevator-types
 * answers; once it does, the API is the source of truth (see `loadProfiles`).
 */
export const FALLBACK_PROFILES: ElevatorTypeProfile[] = [
  {
    code: "PASSENGER",
    name: "Passenger lift", nameAr: "مصعد ركاب",
    description: "Residential and commercial buildings", descriptionAr: "المباني السكنية والتجارية",
    limits: { minWidthMm: 800, maxWidthMm: 2500, minDepthMm: 800, maxDepthMm: 3000, minHeightMm: 2100, maxHeightMm: 3000, maxDoors: 4, minDoorWidthMm: 700, maxDoorWidthMm: 1400, minDoorHeightMm: 2000, maxDoorHeightMm: 2700 },
    defaults: { widthMm: 1100, depthMm: 1400, heightMm: 2300, doorWidthMm: 800, doorHeightMm: 2100, opening: "CENTER", ratedLoadKg: 630 },
    openings: ["CENTER", "SIDE_2", "SIDE_3"],
    loadSteps: [320, 450, 630, 800, 1000, 1275, 1600, 2000],
    sizePresets: [
      { code: "P630", name: "8 persons", nameAr: "8 أشخاص", widthMm: 1100, depthMm: 1400, heightMm: 2300, ratedLoadKg: 630 },
      { code: "P800", name: "10 persons", nameAr: "10 أشخاص", widthMm: 1350, depthMm: 1400, heightMm: 2300, ratedLoadKg: 800 },
      { code: "P1000", name: "13 persons", nameAr: "13 شخصًا", widthMm: 1600, depthMm: 1400, heightMm: 2400, ratedLoadKg: 1000 },
      { code: "P1275", name: "17 persons", nameAr: "17 شخصًا", widthMm: 2000, depthMm: 1400, heightMm: 2400, ratedLoadKg: 1275 },
    ],
    ordersEnabled: true,
  },
  {
    code: "BED",
    name: "Hospital / bed lift", nameAr: "مصعد مستشفى / أسرّة",
    description: "Deep cars for stretchers and hospital beds", descriptionAr: "كابينة عميقة للنقالات وأسرّة المستشفيات",
    limits: { minWidthMm: 1000, maxWidthMm: 2000, minDepthMm: 2000, maxDepthMm: 3000, minHeightMm: 2100, maxHeightMm: 3000, maxDoors: 2, minDoorWidthMm: 900, maxDoorWidthMm: 1400, minDoorHeightMm: 2000, maxDoorHeightMm: 2700 },
    defaults: { widthMm: 1200, depthMm: 2300, heightMm: 2300, doorWidthMm: 1100, doorHeightMm: 2100, opening: "SIDE_2", ratedLoadKg: 1275 },
    openings: ["SIDE_2", "SIDE_3", "CENTER"],
    loadSteps: [1275, 1600, 2000, 2500],
    sizePresets: [
      { code: "B1275", name: "Standard bed", nameAr: "سرير قياسي", widthMm: 1200, depthMm: 2300, heightMm: 2300, ratedLoadKg: 1275 },
      { code: "B1600", name: "Bed + attendants", nameAr: "سرير + مرافقين", widthMm: 1400, depthMm: 2400, heightMm: 2300, ratedLoadKg: 1600 },
      { code: "B2000", name: "ICU bed", nameAr: "سرير عناية مركزة", widthMm: 1500, depthMm: 2700, heightMm: 2300, ratedLoadKg: 2000 },
    ],
    ordersEnabled: true,
  },
  {
    code: "FREIGHT",
    name: "Freight / goods lift", nameAr: "مصعد بضائع",
    description: "Heavy-duty cars for goods, pallets and trolleys", descriptionAr: "كابينة شديدة التحمل للبضائع والطبليات والعربات",
    limits: { minWidthMm: 1100, maxWidthMm: 4000, minDepthMm: 1400, maxDepthMm: 6000, minHeightMm: 2100, maxHeightMm: 3500, maxDoors: 2, minDoorWidthMm: 1000, maxDoorWidthMm: 3000, minDoorHeightMm: 2000, maxDoorHeightMm: 3200 },
    defaults: { widthMm: 1500, depthMm: 2700, heightMm: 2300, doorWidthMm: 1400, doorHeightMm: 2100, opening: "SIDE_2", ratedLoadKg: 2000 },
    openings: ["SIDE_2", "CENTER", "VERTICAL_BIPARTING"],
    loadSteps: [1000, 1600, 2000, 2500, 3000, 4000, 5000],
    sizePresets: [
      { code: "F1600", name: "Light goods", nameAr: "بضائع خفيفة", widthMm: 1400, depthMm: 2400, heightMm: 2300, ratedLoadKg: 1600 },
      { code: "F2000", name: "Pallet", nameAr: "طبليات", widthMm: 1500, depthMm: 2700, heightMm: 2300, ratedLoadKg: 2000 },
      { code: "F3000", name: "Heavy goods", nameAr: "بضائع ثقيلة", widthMm: 2000, depthMm: 3000, heightMm: 2500, ratedLoadKg: 3000 },
    ],
    ordersEnabled: true,
  },
  {
    code: "HOME",
    name: "Home lift", nameAr: "مصعد منزلي",
    description: "Compact lifts for villas and private homes", descriptionAr: "مصاعد مدمجة للفيلات والمنازل الخاصة",
    limits: { minWidthMm: 700, maxWidthMm: 1400, minDepthMm: 700, maxDepthMm: 1600, minHeightMm: 2000, maxHeightMm: 2400, maxDoors: 3, minDoorWidthMm: 650, maxDoorWidthMm: 900, minDoorHeightMm: 1900, maxDoorHeightMm: 2200 },
    defaults: { widthMm: 1000, depthMm: 1250, heightMm: 2200, doorWidthMm: 800, doorHeightMm: 2000, opening: "SWING", ratedLoadKg: 320 },
    openings: ["SWING", "SIDE_2"],
    loadSteps: [150, 250, 320, 400],
    sizePresets: [
      { code: "H250", name: "3 persons", nameAr: "3 أشخاص", widthMm: 900, depthMm: 1100, heightMm: 2200, ratedLoadKg: 250 },
      { code: "H320", name: "4 persons", nameAr: "4 أشخاص", widthMm: 1000, depthMm: 1250, heightMm: 2200, ratedLoadKg: 320 },
      { code: "H400", name: "5 persons", nameAr: "5 أشخاص", widthMm: 1100, depthMm: 1400, heightMm: 2200, ratedLoadKg: 400 },
    ],
    ordersEnabled: true,
  },
];

/** The PASSENGER profile: what an unspecified design is. */
export const FALLBACK_PROFILE: ElevatorTypeProfile = FALLBACK_PROFILES[0];

/** Headroom a door leaf needs under the ceiling. Mirrors the backend's DOOR_HEADROOM_MM. */
export const DOOR_HEADROOM_MM = 100;

/** Bounds the backend DTO puts on a rated load. */
const MIN_RATED_LOAD_KG = 50;
const MAX_RATED_LOAD_KG = 10000;

/** How many undo steps are kept. */
const HISTORY_LIMIT = 50;

const DEFAULT_DIMENSIONS: Dimensions = {
  widthMm: FALLBACK_PROFILE.defaults.widthMm,
  depthMm: FALLBACK_PROFILE.defaults.depthMm,
  heightMm: FALLBACK_PROFILE.defaults.heightMm,
};
/** A passenger lift's default door width. Kept for the legacy configurator. */
export const DEFAULT_DOOR_WIDTH = FALLBACK_PROFILE.defaults.doorWidthMm;

/**
 * Cabin size bounds of a passenger lift, kept for the legacy configurator. The
 * studio reads the active type's bounds from `limits()` instead.
 */
export const DIMENSION_LIMITS = {
  minWidthMm: FALLBACK_PROFILE.limits.minWidthMm,
  maxWidthMm: FALLBACK_PROFILE.limits.maxWidthMm,
  minDepthMm: FALLBACK_PROFILE.limits.minDepthMm,
  maxDepthMm: FALLBACK_PROFILE.limits.maxDepthMm,
  minHeightMm: FALLBACK_PROFILE.limits.minHeightMm,
  maxHeightMm: FALLBACK_PROFILE.limits.maxHeightMm,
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
/**
 * Option ids of a design loaded before the catalog arrived: they can only be
 * sorted into groups once `loadCatalog` knows which group owns each option.
 */
let pendingOptionIds: string[] | null = null;

/** What is written to localStorage: the design, never server truth or history. */
function persistedSlice(s: CabinDesignState) {
  return {
    modelId: s.modelId,
    elevatorType: s.elevatorType,
    ratedLoadKg: s.ratedLoadKg,
    designName: s.designName,
    savedDesignId: s.savedDesignId,
    savedHash: s.savedHash,
    edited: s.edited,
    dimensions: s.dimensions,
    doors: s.doors,
    selections: s.selections,
    cop: s.cop,
    layout: s.layout,
    layoutPlaced: s.layoutPlaced,
  };
}
type PersistedDesign = ReturnType<typeof persistedSlice>;

/**
 * The visitor's own design, set aside while a shared design is previewed
 * (`sharedPreview`). Module state, like the quote timer: never persisted.
 */
let previewStash: PersistedDesign | null = null;

/**
 * `quoteError` when the API rate-limited the quote (429). Not shown verbatim:
 * the UI swaps it for its localized "retrying shortly" text, and the store
 * retries on its own.
 */
export const QUOTE_THROTTLED = "__quote_throttled__";
const THROTTLE_RETRY_DEFAULT_MS = 5000;

/**
 * `quoteError` when no usable answer came back: no response (offline, a
 * stalled connection), a 5xx, or nothing within QUOTE_TIMEOUT_MS. The UI shows
 * its localized "couldn't price" text with a Retry button, never a spinner
 * that waits forever.
 */
export const QUOTE_FAILED = "__quote_failed__";
/**
 * The longest the price pill says «جارٍ التسعير…». The HTTP client has its own
 * 30 s timeout, but that clock only starts once the request is actually sent:
 * inside the Montra app the WebView bridge may hold requests back until the
 * session handoff settles, so the store keeps its own watchdog.
 */
export const QUOTE_TIMEOUT_MS = 20_000;

const DESIGN_STORAGE_KEY = "cabin-design-storage";

/**
 * True while a shared design is on show: the design key in localStorage is
 * not written at all, so this tab can never overwrite a design another tab
 * saved meanwhile. Leaving the preview re-reads storage instead.
 */
let holdDesignStorage = false;

function storedDesignRaw(): string | null {
  try {
    return typeof window === "undefined" ? null : localStorage.getItem(DESIGN_STORAGE_KEY);
  } catch {
    return null;
  }
}

/** Everything undo/redo restores. */
export type DesignSnapshot = Pick<
  CabinDesignState,
  "elevatorType" | "ratedLoadKg" | "dimensions" | "doors" | "selections" | "cop" | "modelId" | "layout" | "layoutPlaced"
>;

type SizePreset = ElevatorTypeProfile["sizePresets"][number];

export interface LoadDesignInput {
  elevatorType?: ElevatorType | null;
  ratedLoadKg?: number | null;
  name?: string | null;
  id?: string | null;
  widthMm: number;
  depthMm: number;
  heightMm: number;
  doorPlacements: Array<Omit<DoorPlacement, "id">>;
  copPlacement?: CopPlacement | null;
  modelId?: string | null;
  optionIds: string[];
  layout?: CabinLayout | null;
}

interface CabinDesignState {
  catalog: CabinCatalog | null;
  catalogLoading: boolean;
  catalogError: string | null;

  models: CabinModel[] | null;
  modelId: string | null;

  /** Profiles from the API; null until they load (FALLBACK_PROFILES apply meanwhile). */
  profiles: ElevatorTypeProfile[] | null;
  elevatorType: ElevatorType;
  /** null = auto (the load recommended for the floor area). */
  ratedLoadKg: number | null;
  designName: string;
  savedDesignId: string | null;
  /**
   * `designHash` of the design + name as last saved to `savedDesignId`; null
   * when never saved. Persisted with the design, so "Saved" survives a reload
   * when nothing changed. Undo/redo leave it alone — undoing back to the saved
   * state reads as saved again.
   */
  savedHash: string | null;
  /**
   * Bumped whenever the design is replaced wholesale (reset, startFromScratch,
   * loadDesign). A save that started under another epoch belongs to a design
   * that is gone, so it must not mark this one saved. Not persisted, not history.
   */
  designEpoch: number;
  /**
   * True once the customer changed the design since it was started or loaded
   * (any undoable edit). Lets "discard unsaved changes?" tell real work from
   * an untouched fresh design. Persisted.
   */
  edited: boolean;

  dimensions: Dimensions;
  doors: DoorPlacement[];
  /** groupId -> selected optionIds. MULTI groups may hold more than one. */
  selections: Record<string, string[]>;
  /**
   * Where the control panel sits. Always kept buildable: every door or size
   * change re-seats it (see `fitCop`), so it is null only with no door.
   */
  cop: CopPlacement | null;
  /**
   * Where the handrails, mirror, feature panel and skirting go. Null means
   * "Montra's recommendation for this car" (recommendedLayout), which follows
   * the doors and panel automatically; set once the customer places anything.
   */
  layout: CabinLayout | null;
  /**
   * Whether the customer placed the fixtures themselves. False while the
   * layout carries only design choices (wall finishes, lighting, panel
   * details…): the handrail, mirror and panel then keep following Montra's
   * recommendation. Defaults to true so a layout persisted before this flag
   * existed keeps its placement.
   */
  layoutPlaced: boolean;

  quote: CabinQuote | null;
  quoteLoading: boolean;
  /** Why the design cannot be built — names the choice to change. */
  quoteError: string | null;

  armedWall: WallId | null;
  selectedDoorId: string | null;

  /**
   * A shared design (read-only link) is on show in place of the visitor's own.
   * While true, persistence is frozen on the visitor's design as it was when
   * the preview began (see `partialize`) and no price is fetched. Not persisted,
   * so a reload always comes back to the visitor's own design.
   */
  sharedPreview: boolean;
  /** Undo stack, oldest first. Not persisted. */
  past: DesignSnapshot[];
  /** Redo stack, most recently undone last. Not persisted. */
  future: DesignSnapshot[];

  loadCatalog: () => Promise<void>;
  loadModels: () => Promise<void>;
  loadProfiles: () => Promise<void>;
  /** The active type's profile (API once loaded, FALLBACK_PROFILES until then). */
  profile: () => ElevatorTypeProfile;
  limits: () => ElevatorTypeProfile["limits"];
  setElevatorType: (type: ElevatorType) => void;
  setRatedLoad: (kg: number | null) => void;
  setDesignName: (name: string) => void;
  setSavedDesignId: (id: string | null) => void;
  /** Records a successful save: the design's id and the hash of what was sent. */
  markSaved: (id: string, hash: string) => void;
  applyModel: (model: CabinModel, opts?: { finishesOnly?: boolean }) => void;
  applySizePreset: (preset: SizePreset) => void;
  loadDesign: (d: LoadDesignInput) => void;
  /** Shows a shared design without touching the visitor's persisted one. */
  beginSharedPreview: (d: LoadDesignInput) => void;
  /** Puts the visitor's own design back; a no-op outside a preview. */
  endSharedPreview: () => void;
  /** The shared design becomes the visitor's working design: a new, unsaved copy named `name`. */
  adoptSharedPreview: (name: string) => void;
  startFromScratch: () => void;
  setDimensions: (patch: Partial<Dimensions>) => void;
  armWall: (wall: WallId | null) => void;
  /** Places a door as near `offsetMm` as the wall allows; false when it is full or the type allows no more. */
  addDoorAt: (wall: WallId, offsetMm: number, widthMm?: number) => boolean;
  /** Adds a door in the most central free spot of a wall. */
  addDoor: (wall: WallId) => boolean;
  /** Drag step: never checkpoints — call `checkpoint()` once at drag start. */
  moveDoor: (id: string, offsetMm: number) => void;
  setDoorWall: (id: string, wall: WallId) => boolean;
  setDoorWidth: (id: string, widthMm: number) => void;
  /** Ignored when the active type does not offer `opening`. */
  setDoorOpening: (id: string, opening: DoorOpening) => void;
  /** Every door gets `opening`, as one undo step. Ignored when the type does not offer it. */
  setAllDoorOpenings: (opening: DoorOpening) => void;
  setDoorHeight: (id: string, heightMm: number) => void;
  selectDoor: (id: string | null) => void;
  /** Removes a door; false (and no history entry) for an unknown id or the cabin's last door. */
  removeDoor: (id: string) => boolean;
  toggleOption: (groupId: string, optionId: string) => void;
  /** Moves the panel to another wall, as central as it fits; false when that wall is full. */
  setCopWall: (wall: WallId) => boolean;
  /** Drag step: never checkpoints — call `checkpoint()` once at drag start. */
  moveCop: (offsetMm: number) => void;
  /** Puts the panel back in the usual spot beside the first door. */
  resetCop: () => void;
  /** Re-seat the panel after the doors or the cabin changed. */
  reseatCop: () => void;
  /** What the layout rules need to know about the car. */
  layoutContext: () => LayoutContext;
  /** The layout in force: the customer's, clamped to the car, or the recommendation. */
  effectiveLayout: () => CabinLayout;
  layoutIssues: () => LayoutIssue[];
  /** The layout as drawn and exported: only fixtures the design includes. */
  drawnLayout: () => CabinLayout;
  /** Change any part of the layout (one undo step). A fix from an issue is such a patch. */
  setLayout: (patch: Partial<CabinLayout>, opts?: { checkpoint?: boolean }) => void;
  /** Back to Montra's recommended placement (design choices such as wall finishes stay). */
  resetLayout: () => void;
  /** One wall's own finish; null = the main wall finish. */
  setWallFinish: (wall: WallId, optionId: string | null) => void;
  /** The main wall finish on every wall: own finishes give way to it, bands and glass stay. One undo step. */
  setAllWallsFinish: (optionId: string) => void;
  /** Puts a mirror or a handrail on `wall`, choosing the catalog's first when the design has none. One undo step. */
  placeOnWall: (slot: "MIRROR" | "HANDRAIL", wall: WallId) => void;
  /** A two-tone wall (lower band + upper band); null = one tone. */
  setWallSplit: (wall: WallId, split: { heightMm: number; lowerOptionId: string | null } | null) => void;
  /** Panoramic glass on a wall (validation flags a wall with a door or the panel). */
  setWallGlass: (wall: WallId, glass: boolean) => void;
  /** Every other wall takes this wall's finish and two-tone split (never its glass). */
  applyWallToAll: (wall: WallId) => void;
  /** Lighting mood; a partial patch over the current (or default) mood. */
  setLighting: (patch: Partial<LightingSpec>) => void;
  /** Control-panel details; a partial patch over the current (or the panel's default) details. */
  setCopDetails: (patch: Partial<CopDetails>) => void;
  setDoorFinish: (optionId: string | null) => void;
  setSkirtingFinish: (optionId: string | null) => void;
  /** The control-panel details in force (the chosen ones, or what the panel option implies). */
  copDetails: () => CopDetails;

  /* design control v2 (Pro depth) — each one undo step */
  /** A wall's vertical panelisation; null = none. */
  setWallPanels: (wall: WallId, panels: WallPanels | null) => void;
  /** A wall's horizontal mid-rail / bumper; null = none. */
  setWallRail: (wall: WallId, rail: WallRail | null) => void;
  /** Adds a feature panel on the freest wall (at most 4); false when there is no room or no slot left. */
  addFeaturePanel: () => boolean;
  /** Patch feature panel `index`; `checkpoint: false` while dragging. */
  updateFeaturePanel: (index: number, patch: Partial<FeaturePanelPlacement>, opts?: { checkpoint?: boolean }) => void;
  removeFeaturePanel: (index: number) => void;
  /** A second mirror opposite / beside the first; false when there already are two or no mirror is chosen. */
  addMirror: () => boolean;
  /** Patch mirror `index` (0 = the first). */
  updateMirror: (index: number, patch: Partial<MirrorPlacement>, opts?: { checkpoint?: boolean }) => void;
  removeExtraMirror: () => void;
  /** Mirror look for every mirror; a shape change also re-shapes the mirrors (full height, strip). */
  setMirrorStyle: (patch: Partial<MirrorStyle>) => void;
  setHandrailStyle: (patch: Partial<HandrailStyle> | null) => void;
  setCeilingSpec: (patch: Partial<CeilingSpec> | null) => void;
  setFloorSpec: (patch: Partial<FloorSpec> | null) => void;
  setCarDoorSpec: (patch: Partial<CarDoorSpec> | null) => void;
  setCornerSpec: (patch: Partial<CornerSpec> | null) => void;
  setLandingSpec: (patch: Partial<Omit<LandingSpec, "lop">> & { lop?: Partial<LandingSpec["lop"]> } | null) => void;
  reset: () => void;

  /** Push the current design onto the undo stack and clear redo. */
  checkpoint: () => void;
  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;

  refreshQuote: () => Promise<void>;
  scheduleQuote: () => void;
  selectedOptionIds: () => string[];
  optionIdFor: (groupCode: string) => string | null;
  buildInput: () => CabinDesignInput;
  validate: () => { ok: boolean; missingGroups: string[] };
}

export const useCabinDesignStore = create<CabinDesignState>()(
  persist(
    (set, get, api) => {
      /** Re-seat the panel and ask for a new price — after every design change. */
      const settle = () => {
        get().reseatCop();
        get().scheduleQuote();
      };

      /** Keep the selection only while the selected door still exists. */
      const keepSelected = (doors: DoorPlacement[]) =>
        doors.some((d) => d.id === get().selectedDoorId)
          ? get().selectedDoorId
          : null;

      /** Required groups start on their first option, so the preview can paint. */
      const requiredDefaults = () =>
        Object.fromEntries(
          (get().catalog?.groups ?? [])
            .filter((group) => group.isRequired && group.options.length)
            .map((group) => [group.id, [group.options[0].id]]),
        ) as Record<string, string[]>;

      /**
       * Fill every required group left empty with its default (the same rule as
       * loadCatalog: its first option). Anything already chosen wins.
       */
      const withRequiredDefaults = (selections: Record<string, string[]>) => {
        const filled = { ...selections };
        for (const [groupId, optionIds] of Object.entries(requiredDefaults())) {
          if (!filled[groupId]?.length) filled[groupId] = optionIds;
        }
        return filled;
      };

      /** Sort option ids into their catalog groups; unknown ids are dropped. */
      const selectionsFor = (
        optionIds: string[],
        catalog: CabinCatalog | null = get().catalog,
      ) => {
        const groupOf = new Map(
          (catalog?.groups ?? []).flatMap((g) =>
            g.options.map((o) => [o.id, g.id] as const),
          ),
        );
        const selections: Record<string, string[]> = {};
        for (const optionId of optionIds) {
          const groupId = groupOf.get(optionId);
          if (!groupId) continue;
          selections[groupId] = [...(selections[groupId] ?? []), optionId];
        }
        return selections;
      };

      return {
        catalog: null,
        catalogLoading: false,
        catalogError: null,

        models: null,
        modelId: null,

        profiles: null,
        elevatorType: "PASSENGER",
        ratedLoadKg: null,
        designName: "",
        savedDesignId: null,
        savedHash: null,
        designEpoch: 0,
        edited: false,

        dimensions: { ...DEFAULT_DIMENSIONS },
        doors: [],
        selections: {},
        cop: null,
        layout: null,
        layoutPlaced: true,

        quote: null,
        quoteLoading: false,
        quoteError: null,

        armedWall: null,
        selectedDoorId: null,
        sharedPreview: false,

        past: [],
        future: [],

        loadCatalog: async () => {
          set({ catalogLoading: true, catalogError: null });
          try {
            const catalog = await apiClient.getCabinCatalog();

            // Drop any persisted selection that is no longer in the catalog, and
            // preselect the first option of each required group so the preview has
            // something to paint immediately.
            const valid: Record<string, string[]> = {};
            const previous = pendingOptionIds
              ? selectionsFor(pendingOptionIds, catalog)
              : get().selections;
            pendingOptionIds = null;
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
              const { dimensions, doors } = get();
              set({ doors: withDefaultDoor(doors, dimensions, get().profile()) });
            }
            // A design saved before the panel existed comes back without one.
            settle();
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

        loadProfiles: async () => {
          let profiles: ElevatorTypeProfile[];
          try {
            profiles = await apiClient.getElevatorTypes();
          } catch {
            return; // The fallback profiles stay in force.
          }
          if (!Array.isArray(profiles) || profiles.length === 0) return;
          set({ profiles });

          // A persisted design may predate the profiles (eight doors, or a size
          // this type no longer allows). The server refuses such a design, so
          // bring it inside the profile — silently, without an undo step.
          const { dimensions, doors } = get();
          const profile = get().profile();
          const nextDims = clampDimensions(dimensions, profile.limits);
          let nextDoors = normaliseDoors(doors, nextDims, profile);
          if (doors.length > 0 && nextDoors.length === 0)
            nextDoors = withDefaultDoor(nextDoors, nextDims, profile);
          if (
            JSON.stringify(nextDims) === JSON.stringify(dimensions) &&
            JSON.stringify(nextDoors) === JSON.stringify(doors)
          )
            return;
          set({
            dimensions: nextDims,
            doors: nextDoors,
            selectedDoorId: keepSelected(nextDoors),
          });
          settle();
        },

        profile: () => profileIn(get().profiles, get().elevatorType),

        limits: () => get().profile().limits,

        setElevatorType: (type) => {
          if (type === get().elevatorType) return;
          get().checkpoint();
          const profile = profileIn(get().profiles, type);
          const dimensions = clampDimensions(
            {
              widthMm: profile.defaults.widthMm,
              depthMm: profile.defaults.depthMm,
              heightMm: profile.defaults.heightMm,
            },
            profile.limits,
          );
          // Walls and (clamped) widths survive; heights and disallowed openings
          // take the new type's defaults.
          let doors = normaliseDoors(
            get().doors.map((d) => ({
              ...d,
              heightMm: profile.defaults.doorHeightMm,
            })),
            dimensions,
            profile,
          );
          if (doors.length === 0)
            doors = withDefaultDoor(doors, dimensions, profile);
          set({
            elevatorType: type,
            ratedLoadKg:
              get().ratedLoadKg === null ? null : profile.defaults.ratedLoadKg,
            dimensions,
            doors,
            // A new kind of car: fixtures go back to Montra's placement for it;
            // design choices (wall finishes, lighting…) carry over.
            layout: designOnlyLayout(get().layout),
            layoutPlaced: !designOnlyLayout(get().layout),
            selectedDoorId: keepSelected(doors),
            armedWall: null,
          });
          settle();
        },

        setRatedLoad: (kg) => {
          const next =
            kg === null || !Number.isFinite(kg)
              ? null
              : clamp(Math.round(kg), MIN_RATED_LOAD_KG, MAX_RATED_LOAD_KG);
          if (next === get().ratedLoadKg) return;
          get().checkpoint();
          set({ ratedLoadKg: next });
          get().scheduleQuote();
        },

        setDesignName: (name) => set({ designName: name }),

        setSavedDesignId: (id) =>
          set(id === get().savedDesignId ? { savedDesignId: id } : { savedDesignId: id, savedHash: null }),
        markSaved: (id, hash) => set({ savedDesignId: id, savedHash: hash }),

        applyModel: (model, opts) => {
          get().checkpoint();
          const finishes = selectionsFor(
            (model.modelOptions ?? []).map((o) => o.optionId),
          );

          if (opts?.finishesOnly) {
            // Keep the customer's own choice in any group the model says nothing
            // about; a required group nobody filled gets its default.
            set({
              modelId: model.id,
              selections: withRequiredDefaults({ ...get().selections, ...finishes }),
            });
            get().scheduleQuote();
            return;
          }

          const elevatorType = model.elevatorType ?? "PASSENGER";
          const profile = profileIn(get().profiles, elevatorType);
          const dimensions = clampDimensions(
            {
              widthMm: model.widthMm,
              depthMm: model.depthMm,
              heightMm: model.heightMm,
            },
            profile.limits,
          );
          let doors = normaliseDoors(
            (model.defaultDoorPlacements ?? []).map((d) => ({
              ...d,
              id: nextDoorId(),
            })),
            dimensions,
            profile,
          );
          if (doors.length === 0)
            doors = withDefaultDoor(doors, dimensions, profile);

          set({
            modelId: model.id,
            elevatorType,
            ratedLoadKg: model.ratedLoadKg ?? null,
            dimensions,
            // A model that says nothing about a required group would leave the
            // design unquotable: those groups get their default, model picks win.
            selections: withRequiredDefaults(finishes),
            doors,
            selectedDoorId: null,
            armedWall: null,
            cop: null,
            layout: null,
            layoutPlaced: true,
          });
          settle();
        },

        applySizePreset: (preset) => {
          get().checkpoint();
          const profile = get().profile();
          const dimensions = clampDimensions(
            {
              widthMm: preset.widthMm,
              depthMm: preset.depthMm,
              heightMm: preset.heightMm,
            },
            profile.limits,
          );
          let doors = normaliseDoors(get().doors, dimensions, profile);
          if (doors.length === 0)
            doors = withDefaultDoor(doors, dimensions, profile);
          set({
            dimensions,
            doors,
            ratedLoadKg: clamp(
              Math.round(preset.ratedLoadKg),
              MIN_RATED_LOAD_KG,
              MAX_RATED_LOAD_KG,
            ),
            selectedDoorId: keepSelected(doors),
          });
          settle();
        },

        loadDesign: (d) => {
          if (quoteTimer) clearTimeout(quoteTimer);
          quoteRun += 1;
          const elevatorType = d.elevatorType ?? "PASSENGER";
          const profile = profileIn(get().profiles, elevatorType);
          const dimensions = clampDimensions(
            { widthMm: d.widthMm, depthMm: d.depthMm, heightMm: d.heightMm },
            profile.limits,
          );
          let doors = normaliseDoors(
            (d.doorPlacements ?? []).map((door) => ({ ...door, id: nextDoorId() })),
            dimensions,
            profile,
          );
          if (doors.length === 0)
            doors = withDefaultDoor(doors, dimensions, profile);

          // Without a catalog the options cannot be grouped yet; loadCatalog will.
          const catalogReady = !!get().catalog;
          pendingOptionIds = catalogReady ? null : [...d.optionIds];

          set({
            elevatorType,
            ratedLoadKg:
              d.ratedLoadKg == null
                ? null
                : clamp(Math.round(d.ratedLoadKg), MIN_RATED_LOAD_KG, MAX_RATED_LOAD_KG),
            designName: d.name ?? "",
            savedDesignId: d.id ?? null,
            savedHash: null,
            designEpoch: get().designEpoch + 1,
            edited: false,
            modelId: d.modelId ?? null,
            dimensions,
            doors,
            selections: catalogReady ? selectionsFor(d.optionIds) : {},
            cop: d.copPlacement ?? null,
            layout: d.layout ? normalizeLayout(d.layout, dimensions) : null,
            // A saved placement can't be told from a recommended one: keep it as saved.
            layoutPlaced: true,
            quote: null,
            quoteError: null,
            quoteLoading: false,
            armedWall: null,
            selectedDoorId: null,
            past: [],
            future: [],
          });
          settle();
        },

        beginSharedPreview: (d) => {
          // A second shared link opened mid-preview keeps the original stash:
          // the stash must always be the visitor's own design.
          if (!get().sharedPreview) {
            previewStash = persistedSlice(get());
            holdDesignStorage = true;
            set({ sharedPreview: true });
          }
          get().loadDesign({ ...d, id: null });
        },

        endSharedPreview: () => {
          if (!get().sharedPreview) return;
          const stash = previewStash;
          previewStash = null;
          if (quoteTimer) clearTimeout(quoteTimer);
          quoteRun += 1;
          pendingOptionIds = null;
          // Storage still holds this visitor's design — or a newer one another
          // tab saved during the preview. Re-read it rather than writing the
          // stash over it; the stash is only the fallback for empty storage.
          set({
            sharedPreview: false,
            designEpoch: get().designEpoch + 1,
            quote: null,
            quoteError: null,
            quoteLoading: false,
            armedWall: null,
            selectedDoorId: null,
            past: [],
            future: [],
          });
          const fromStorage = storedDesignRaw() != null;
          if (fromStorage) void api.persist.rehydrate();
          holdDesignStorage = false;
          if (!fromStorage && stash) set({ ...stash });
          if (get().catalog) settle();
        },

        adoptSharedPreview: (name) => {
          if (!get().sharedPreview) return;
          previewStash = null;
          // The copy becomes this visitor's design: from here on it persists.
          holdDesignStorage = false;
          set({
            sharedPreview: false,
            designName: name,
            savedDesignId: null,
            savedHash: null,
            // A copy nobody saved yet is real work: "discard changes?" must guard it.
            edited: true,
            designEpoch: get().designEpoch + 1,
            past: [],
            future: [],
          });
          settle();
        },

        startFromScratch: () => {
          get().checkpoint();
          const profile = get().profile();
          const dimensions = clampDimensions(
            {
              widthMm: profile.defaults.widthMm,
              depthMm: profile.defaults.depthMm,
              heightMm: profile.defaults.heightMm,
            },
            profile.limits,
          );
          const doors = withDefaultDoor([], dimensions, profile);
          pendingOptionIds = null;
          set({
            modelId: null,
            ratedLoadKg: null,
            designName: "",
            savedDesignId: null,
            savedHash: null,
            designEpoch: get().designEpoch + 1,
            edited: false,
            dimensions,
            doors,
            selections: requiredDefaults(),
            cop: null,
            layout: null,
            layoutPlaced: true,
            armedWall: null,
            selectedDoorId: doors[0]?.id ?? null,
          });
          settle();
        },

        setDimensions: (patch) => {
          const { dimensions, doors } = get();
          const profile = get().profile();
          const next = clampDimensions({ ...dimensions, ...patch }, profile.limits);
          // Keep doors on their (possibly shorter) walls, without overlapping, and
          // every leaf at least DOOR_HEADROOM_MM under the ceiling.
          const fixed = normaliseDoors(doors, next, profile);
          if (
            JSON.stringify(next) === JSON.stringify(dimensions) &&
            JSON.stringify(fixed) === JSON.stringify(doors)
          )
            return;
          get().checkpoint();
          set({
            dimensions: next,
            doors: fixed,
            selectedDoorId: keepSelected(fixed),
          });
          settle();
        },

        armWall: (wall) => set({ armedWall: wall }),

        addDoorAt: (wall, offsetMm, widthMm) => {
          const { dimensions, doors } = get();
          const door = placeDoor(
            wall,
            offsetMm,
            widthMm,
            doors,
            dimensions,
            get().profile(),
          );
          if (!door) return false;
          get().checkpoint();
          set({
            doors: [...doors, door],
            armedWall: null,
            selectedDoorId: door.id,
          });
          settle();
          return true;
        },

        addDoor: (wall) => {
          const width = get().profile().defaults.doorWidthMm;
          return get().addDoorAt(
            wall,
            wallLengthMm(wall, get().dimensions) / 2 - width / 2,
          );
        },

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
          settle(); // Server validation also depends on placement.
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
          if (!slot || slot.widthMm < get().limits().minDoorWidthMm) return false;
          get().checkpoint();
          set({
            doors: doors.map((d) => (d.id === id ? { ...d, wall, ...slot } : d)),
            selectedDoorId: id,
          });
          settle();
          return true;
        },

        setDoorWidth: (id, widthMm) => {
          const { dimensions, doors } = get();
          const limits = get().limits();
          const next = doors.map((d) => {
            if (d.id !== id) return d;
            const [start, end] = doorRange(d, doors, dimensions);
            const hi = Math.min(limits.maxDoorWidthMm, end - start);
            const w = Math.round(
              Math.min(
                Math.max(
                  limits.minDoorWidthMm,
                  Number.isFinite(widthMm) ? widthMm : limits.minDoorWidthMm,
                ),
                hi,
              ),
            );
            // Grow around the door's centre, then keep it inside its span.
            const centred = d.offsetMm + (d.widthMm - w) / 2;
            return {
              ...d,
              widthMm: w,
              offsetMm: Math.round(Math.min(Math.max(centred, start), end - w)),
            };
          });
          if (JSON.stringify(next) === JSON.stringify(doors)) return;
          get().checkpoint();
          set({ doors: next });
          settle();
        },

        setDoorOpening: (id, opening) => {
          const door = get().doors.find((d) => d.id === id);
          if (!door || door.opening === opening) return;
          if (!get().profile().openings.includes(opening)) return;
          get().checkpoint();
          set({
            doors: get().doors.map((d) => (d.id === id ? { ...d, opening } : d)),
          });
          get().scheduleQuote();
        },

        setAllDoorOpenings: (opening) => {
          const { doors } = get();
          if (!get().profile().openings.includes(opening)) return;
          if (doors.every((d) => d.opening === opening)) return;
          get().checkpoint();
          set({ doors: doors.map((d) => ({ ...d, opening })) });
          get().scheduleQuote();
        },

        setDoorHeight: (id, heightMm) => {
          const door = get().doors.find((d) => d.id === id);
          if (!door) return;
          const h = clampDoorHeight(
            Number.isFinite(heightMm) ? heightMm : get().profile().defaults.doorHeightMm,
            get().dimensions,
            get().limits(),
          );
          if (h === door.heightMm) return;
          get().checkpoint();
          set({
            doors: get().doors.map((d) => (d.id === id ? { ...d, heightMm: h } : d)),
          });
          get().scheduleQuote();
        },

        selectDoor: (id) => set({ selectedDoorId: id }),

        removeDoor: (id) => {
          const { doors } = get();
          // A cabin always keeps at least one door.
          if (doors.length <= 1 || !doors.some((d) => d.id === id)) return false;
          get().checkpoint();
          set((s) => ({
            doors: s.doors.filter((d) => d.id !== id),
            selectedDoorId: s.selectedDoorId === id ? null : s.selectedDoorId,
          }));
          settle();
          return true;
        },

        toggleOption: (groupId, optionId) => {
          const group = get().catalog?.groups.find((g) => g.id === groupId);
          const multi = group?.selectionMode === "MULTI";
          const current = get().selections[groupId] ?? [];
          let next: string[];
          if (multi) {
            next = current.includes(optionId)
              ? current.filter((id) => id !== optionId)
              : [...current, optionId];
          } else {
            // A required single-choice group must keep its selection: tapping the
            // chosen option again would otherwise silently invalidate the design.
            next =
              current.includes(optionId) && !group?.isRequired ? [] : [optionId];
          }
          if (JSON.stringify(next) === JSON.stringify(current)) return;
          get().checkpoint();
          set((s) => ({ selections: { ...s.selections, [groupId]: next } }));
          get().scheduleQuote();
        },

        setCopWall: (wall) => {
          const { cop, doors, dimensions } = get();
          if (cop?.wall === wall) return true;
          const slot = copSlot(wall, wallLengthMm(wall, dimensions) / 2, doors, dimensions);
          if (!slot) return false;
          get().checkpoint();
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
          const { cop, doors, dimensions } = get();
          const next = defaultCopPlacement(doors, dimensions);
          if (JSON.stringify(next) === JSON.stringify(cop)) return;
          get().checkpoint();
          set({ cop: next });
        },

        reseatCop: () => {
          const { cop, doors, dimensions } = get();
          set({ cop: fitCop(cop, doors, dimensions) });
        },

        layoutContext: () => {
          const s = get();
          const chosen = (slot: "MIRROR" | "HANDRAIL") => {
            const group = groupForSlot(s.catalog, slot);
            return !!group && (s.selections[group.id]?.length ?? 0) > 0;
          };
          const wallGroup = groupForSlot(s.catalog, "WALL");
          const glass = glassWalls(s.layout);
          const floorGroup = groupForSlot(s.catalog, "FLOOR");
          return {
            dimensions: s.dimensions,
            doors: s.doors,
            cop: s.cop,
            hasMirror: chosen("MIRROR"),
            hasHandrail: chosen("HANDRAIL"),
            ...(wallGroup ? { wallOptionIds: wallGroup.options.map((o) => o.id) } : {}),
            ...(floorGroup ? { floorOptionIds: floorGroup.options.map((o) => o.id) } : {}),
            ...(glass.length ? { avoidWalls: glass } : {}),
          };
        },

        effectiveLayout: () => {
          const s = get();
          const ctx = s.layoutContext();
          const recommended = recommendedLayout(ctx);
          if (!s.layout) return recommended;
          // Only design choices so far: the fixtures follow the recommendation.
          if (!s.layoutPlaced)
            return normalizeLayout({ ...recommended, ...designFieldsOf(s.layout) }, s.dimensions);
          const layout = normalizeLayout(s.layout, s.dimensions);
          // A fixture whose option was since removed stops being drawn; one chosen
          // after the layout was edited starts at the recommended spot.
          const walls = layout.handrail.walls.length ? layout.handrail.walls : recommended.handrail.walls;
          return normalizeLayout(
            {
              ...layout,
              handrail: { ...layout.handrail, walls: ctx.hasHandrail ? walls : [] },
              mirror: ctx.hasMirror ? (layout.mirror ?? recommended.mirror) : null,
              // A second mirror goes with the first when the mirror option is dropped.
              ...(layout.extraMirrors !== undefined ? { extraMirrors: ctx.hasMirror ? layout.extraMirrors : [] } : {}),
            },
            s.dimensions,
          );
        },

        layoutIssues: () => validateLayout(get().effectiveLayout(), get().layoutContext()),

        // effectiveLayout already leaves out the fixtures the design does not include.
        drawnLayout: () => get().effectiveLayout(),

        setLayout: (patch, opts) => {
          const s = get();
          const placing = PLACEMENT_KEYS.some((key) => key in patch);
          const placed = placing || (!!s.layout && s.layoutPlaced);
          const next = normalizeLayout({ ...s.effectiveLayout(), ...patch }, s.dimensions);
          // Design choices alone that were all taken back: Montra's default again.
          const layout = !placed && !hasDesignChoices(next) ? null : next;
          const layoutPlaced = layout ? placed : true;
          // While the fixtures follow the recommendation only the design choices count.
          const same =
            layoutPlaced === s.layoutPlaced &&
            (layout && !layoutPlaced && s.layout
              ? JSON.stringify(designFieldsOf(layout)) === JSON.stringify(designFieldsOf(s.layout))
              : JSON.stringify(layout) === JSON.stringify(s.layout));
          if (same) return;
          // A drag checkpoints once at its start and streams without history.
          if (opts?.checkpoint !== false) get().checkpoint();
          set({ layout, layoutPlaced });
          get().scheduleQuote();
        },

        resetLayout: () => {
          const s = get();
          if (s.layout === null || !s.layoutPlaced) return;
          get().checkpoint();
          const layout = designOnlyLayout(s.layout);
          set({ layout, layoutPlaced: !layout });
          get().scheduleQuote();
        },

        setWallFinish: (wall, optionId) => {
          const t = wallTreatment(get().effectiveLayout(), wall);
          get().setLayout({ walls: withWall(get().effectiveLayout(), wall, { ...t, optionId }) });
        },

        setAllWallsFinish: (optionId) => {
          const s = get();
          const group = groupForSlot(s.catalog, "WALL");
          if (!group) return;
          let layout = s.effectiveLayout();
          const own = (["FRONT", "BACK", "LEFT", "RIGHT"] as WallId[]).filter((w) => wallTreatment(layout, w).optionId);
          if (!own.length && s.selections[group.id]?.[0] === optionId) return;
          s.checkpoint();
          for (const w of own) layout = { ...layout, walls: withWall(layout, w, { ...wallTreatment(layout, w), optionId: null }) };
          if (own.length) s.setLayout({ walls: layout.walls }, { checkpoint: false });
          set((state) => ({ selections: { ...state.selections, [group.id]: [optionId] } }));
          get().scheduleQuote();
        },

        placeOnWall: (slot, wall) => {
          const group = groupForSlot(get().catalog, slot);
          if (!group?.options.length) return;
          get().checkpoint();
          const had = !!get().selections[group.id]?.length;
          if (!had) set((s) => ({ selections: { ...s.selections, [group.id]: [group.options[0].id] } }));
          const layout = get().effectiveLayout();
          const length = wallLengthMm(wall, get().dimensions);
          if (slot === "HANDRAIL") {
            const walls = had ? layout.handrail.walls : [];
            get().setLayout({ handrail: { ...layout.handrail, walls: [...new Set([...walls, wall])] } }, { checkpoint: false });
          } else if (layout.mirror) {
            const widthMm = Math.min(layout.mirror.widthMm, length);
            get().setLayout({ mirror: { ...layout.mirror, wall, widthMm, offsetMm: Math.round((length - widthMm) / 2) } }, { checkpoint: false });
          }
          get().scheduleQuote();
        },

        setWallSplit: (wall, split) => {
          const t = wallTreatment(get().effectiveLayout(), wall);
          const next: WallSplit | null = split
            ? { heightMm: split.heightMm ?? SPLIT_DEFAULT_MM, lowerOptionId: split.lowerOptionId ?? null }
            : null;
          get().setLayout({ walls: withWall(get().effectiveLayout(), wall, { ...t, split: next }) });
        },

        setWallGlass: (wall, glass) => {
          const t = wallTreatment(get().effectiveLayout(), wall);
          get().setLayout({ walls: withWall(get().effectiveLayout(), wall, { ...t, glass }) });
        },

        applyWallToAll: (wall) => {
          const layout = get().effectiveLayout();
          const source = wallTreatment(layout, wall);
          const walls: Partial<Record<WallId, WallTreatment>> = {};
          for (const w of ["FRONT", "BACK", "LEFT", "RIGHT"] as WallId[]) {
            walls[w] =
              w === wall
                ? source
                : {
                    optionId: source.optionId,
                    split: source.split ? { ...source.split } : null,
                    glass: false,
                    ...(source.panels ? { panels: { ...source.panels } } : {}),
                    ...(source.rail ? { rail: { ...source.rail } } : {}),
                  };
          }
          get().setLayout({ walls });
        },

        setWallPanels: (wall, panels) => {
          const layout = get().effectiveLayout();
          get().setLayout({ walls: withWall(layout, wall, { ...wallTreatment(layout, wall), panels }) });
        },

        setWallRail: (wall, rail) => {
          const layout = get().effectiveLayout();
          get().setLayout({ walls: withWall(layout, wall, { ...wallTreatment(layout, wall), rail }) });
        },

        addFeaturePanel: () => {
          const s = get();
          const layout = s.effectiveLayout();
          const panels = featurePanelsOf(layout);
          if (panels.length >= FEATURE_PANELS_MAX) return false;
          const ctx = s.layoutContext();
          const taken = new Set([...panels.map((p) => p.wall), ...(layout.mirror ? [layout.mirror.wall] : [])]);
          // The first solid wall without a door, preferring one with no panel or mirror yet.
          const order = (["BACK", "LEFT", "RIGHT", "FRONT"] as WallId[]).filter(
            (w) => !s.doors.some((d) => d.wall === w) && !ctx.avoidWalls?.includes(w),
          );
          const wall = order.find((w) => !taken.has(w)) ?? order[0];
          if (!wall) return false;
          const len = wallLengthMm(wall, s.dimensions);
          const width = Math.round(Math.min(600, len * 0.4));
          // Beside whatever is already on that wall.
          const used = panels.filter((p) => p.wall === wall).map((p) => [p.offsetMm, p.offsetMm + p.widthMm] as [number, number]);
          let offset = Math.round((len - width) / 2);
          for (const candidate of [offset, 100, len - width - 100]) {
            if (!used.some(([a, b]) => candidate < b + 80 && a < candidate + width + 80)) {
              offset = candidate;
              break;
            }
          }
          const panel: FeaturePanelPlacement = { wall, offsetMm: offset, widthMm: width, optionId: null, led: true };
          get().setLayout({ featurePanels: [...panels, panel], featurePanel: null });
          return true;
        },

        updateFeaturePanel: (index, patch, opts) => {
          const panels = [...featurePanelsOf(get().effectiveLayout())];
          if (!panels[index]) return;
          panels[index] = { ...panels[index], ...patch };
          get().setLayout({ featurePanels: panels, featurePanel: null }, opts);
        },

        removeFeaturePanel: (index) => {
          const panels = featurePanelsOf(get().effectiveLayout()).filter((_, i) => i !== index);
          get().setLayout({ featurePanels: panels, featurePanel: null });
        },

        addMirror: () => {
          const s = get();
          const layout = s.effectiveLayout();
          const ctx = s.layoutContext();
          const first = layout.mirror;
          if (!ctx.hasMirror || !first || (layout.extraMirrors?.length ?? 0) >= MIRRORS_MAX - 1) return false;
          // Opposite the first mirror when that wall is free, else another solid wall.
          const opposite: Record<WallId, WallId> = { BACK: "FRONT", FRONT: "BACK", LEFT: "RIGHT", RIGHT: "LEFT" };
          const wall = ([opposite[first.wall], "LEFT", "RIGHT", "BACK"] as WallId[]).find(
            (w) => w !== first.wall && !s.doors.some((d) => d.wall === w) && s.cop?.wall !== w && !ctx.avoidWalls?.includes(w),
          );
          if (!wall) return false;
          const len = wallLengthMm(wall, s.dimensions);
          const width = Math.round(Math.min(first.widthMm, len * 0.6));
          const second: MirrorPlacement = { ...first, wall, widthMm: width, offsetMm: Math.round((len - width) / 2) };
          get().setLayout({ extraMirrors: [second] });
          return true;
        },

        updateMirror: (index, patch, opts) => {
          const layout = get().effectiveLayout();
          if (index === 0) {
            if (layout.mirror) get().setLayout({ mirror: { ...layout.mirror, ...patch } }, opts);
            return;
          }
          const extra = [...(layout.extraMirrors ?? [])];
          if (!extra[index - 1]) return;
          extra[index - 1] = { ...extra[index - 1], ...patch };
          get().setLayout({ extraMirrors: extra }, opts);
        },

        removeExtraMirror: () => get().setLayout({ extraMirrors: [] }),

        setMirrorStyle: (patch) => {
          const s = get();
          const layout = s.effectiveLayout();
          const current = layout.mirrorStyle ?? MIRROR_STYLE_DEFAULT;
          const next: MirrorStyle = { ...current, ...patch };
          const changing = !!patch.shape && patch.shape !== current.shape;
          const reshape = (m: MirrorPlacement): MirrorPlacement => shapeMirror(m, next.shape, current.shape, layout, s.dimensions);
          // A shape that re-sizes the mirror is a placement; a pure look change keeps following the recommendation.
          const resized = changing && (next.shape === "FULL_HEIGHT" || next.shape === "STRIP" || current.shape === "FULL_HEIGHT" || current.shape === "STRIP");
          get().setLayout({
            mirrorStyle: next,
            ...(resized && layout.mirror ? { mirror: reshape(layout.mirror) } : {}),
            ...(resized && layout.extraMirrors?.length ? { extraMirrors: layout.extraMirrors.map(reshape) } : {}),
          });
        },

        setHandrailStyle: (patch) =>
          get().setLayout({ handrailStyle: patch ? { ...(get().effectiveLayout().handrailStyle ?? HANDRAIL_STYLE_DEFAULT), ...patch } : null }),

        setCeilingSpec: (patch) =>
          get().setLayout({ ceiling: patch ? { ...(get().effectiveLayout().ceiling ?? CEILING_DEFAULT), ...patch } : null }),

        setFloorSpec: (patch) =>
          get().setLayout({ floor: patch ? { ...(get().effectiveLayout().floor ?? FLOOR_DEFAULT), ...patch } : null }),

        setCarDoorSpec: (patch) =>
          get().setLayout({ carDoor: patch ? { ...(get().effectiveLayout().carDoor ?? CAR_DOOR_DEFAULT), ...patch } : null }),

        setCornerSpec: (patch) =>
          get().setLayout({ corners: patch ? { ...(get().effectiveLayout().corners ?? CORNERS_DEFAULT), ...patch } : null }),

        setLandingSpec: (patch) => {
          const current = get().effectiveLayout().landing ?? LANDING_DEFAULT;
          get().setLayout({ landing: patch ? { ...current, ...patch, lop: { ...current.lop, ...(patch.lop ?? {}) } } : null });
        },

        setLighting: (patch) => {
          const current = get().effectiveLayout().lighting ?? LIGHTING_DEFAULT;
          get().setLayout({ lighting: { ...current, ...patch } });
        },

        copDetails: () => {
          const s = get();
          const chosen = s.effectiveLayout().cop;
          if (chosen) return chosen;
          const code = pickBySlotCode(s, "COP");
          return {
            buttons: /GLASS|TOUCH/.test(code) ? "SQUARE" : "ROUND",
            display: /TFT/.test(code) ? "TFT" : /LCD/.test(code) ? "LCD" : "DOT_MATRIX",
            braille: false,
          };
        },

        setCopDetails: (patch) => {
          get().setLayout({ cop: { ...get().copDetails(), ...patch } });
        },

        setDoorFinish: (optionId) => get().setLayout({ doorFinishOptionId: optionId }),

        setSkirtingFinish: (optionId) => get().setLayout({ skirtingOptionId: optionId }),

        reset: () => {
          if (quoteTimer) clearTimeout(quoteTimer);
          quoteRun += 1;
          pendingOptionIds = null;
          const passenger = profileIn(get().profiles, "PASSENGER");
          set({
            modelId: null,
            elevatorType: "PASSENGER",
            ratedLoadKg: null,
            designName: "",
            savedDesignId: null,
            savedHash: null,
            designEpoch: get().designEpoch + 1,
            edited: false,
            dimensions: {
              widthMm: passenger.defaults.widthMm,
              depthMm: passenger.defaults.depthMm,
              heightMm: passenger.defaults.heightMm,
            },
            doors: [],
            selections: {},
            cop: null,
            layout: null,
            layoutPlaced: true,
            quote: null,
            quoteError: null,
            quoteLoading: false,
            armedWall: null,
            selectedDoorId: null,
            past: [],
            future: [],
          });
        },

        checkpoint: () => {
          const snap = snapshotOf(get());
          const { past } = get();
          const last = past.at(-1);
          const duplicate =
            !!last && JSON.stringify(last) === JSON.stringify(snap);
          set({
            past: duplicate ? past : [...past, snap].slice(-HISTORY_LIMIT),
            future: [],
            edited: true,
          });
        },

        undo: () => {
          const { past, future } = get();
          const previous = past.at(-1);
          if (!previous) return;
          const current = snapshotOf(get());
          set({
            ...previous,
            past: past.slice(0, -1),
            future: [...future, current].slice(-HISTORY_LIMIT),
            armedWall: null,
            selectedDoorId: keepSelected(previous.doors),
          });
          settle();
        },

        redo: () => {
          const { past, future } = get();
          const next = future.at(-1);
          if (!next) return;
          const current = snapshotOf(get());
          set({
            ...next,
            past: [...past, current].slice(-HISTORY_LIMIT),
            future: future.slice(0, -1),
            armedWall: null,
            selectedDoorId: keepSelected(next.doors),
          });
          settle();
        },

        canUndo: () => get().past.length > 0,

        canRedo: () => get().future.length > 0,

        /** Coalesce rapid edits into one request. */
        scheduleQuote: () => {
          if (quoteTimer) clearTimeout(quoteTimer);
          quoteRun += 1;
          // A shared design is shown without a price.
          if (get().sharedPreview) {
            set({ quote: null, quoteError: null, quoteLoading: false });
            return;
          }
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
          if (!ok || get().sharedPreview) {
            set({ quote: null, quoteError: null, quoteLoading: false });
            return;
          }

          const run = ++quoteRun;
          set({ quoteLoading: true, quoteError: null });
          const abort = typeof AbortController !== "undefined" ? new AbortController() : null;
          let watchdog: ReturnType<typeof setTimeout> | null = null;
          const timedOut = new Promise<never>((_, reject) => {
            watchdog = setTimeout(() => {
              abort?.abort();
              reject({ quoteTimeout: true });
            }, QUOTE_TIMEOUT_MS);
          });
          try {
            const quote = await Promise.race([
              apiClient.quoteCabin(get().buildInput(), { signal: abort?.signal }),
              timedOut,
            ]);
            if (run !== quoteRun) return; // a newer edit already asked
            set({ quote, quoteLoading: false, quoteError: null });
          } catch (e: any) {
            if (run !== quoteRun) return;
            const status: number | undefined = e?.response?.status;
            if (e?.quoteTimeout || !status || status >= 500) {
              // No usable answer: say so (the pill offers Retry) instead of spinning.
              set({ quote: null, quoteLoading: false, quoteError: QUOTE_FAILED });
              return;
            }
            if (e?.response?.status === 429) {
              // Rate limited: never show the raw ThrottlerException text; retry
              // shortly (unless an edit reschedules first — it clears the timer).
              const after = Number(e?.response?.headers?.["retry-after"]);
              const waitMs = Number.isFinite(after) && after > 0
                ? clamp(after * 1000, 2000, 30000)
                : THROTTLE_RETRY_DEFAULT_MS;
              set({ quote: null, quoteLoading: false, quoteError: QUOTE_THROTTLED });
              if (quoteTimer) clearTimeout(quoteTimer);
              quoteTimer = setTimeout(() => {
                if (run === quoteRun) void get().refreshQuote();
              }, waitMs);
              return;
            }
            // A 422 names the choice that no factory can build — show it verbatim,
            // it is the only thing that tells the customer what to change.
            set({
              quote: null,
              quoteLoading: false,
              quoteError: e?.response?.data?.message || QUOTE_FAILED,
            });
          } finally {
            if (watchdog) clearTimeout(watchdog);
          }
        },

        selectedOptionIds: () => Object.values(get().selections).flat(),

        /** The option chosen in a group, by the group's stable code. */
        optionIdFor: (groupCode) => {
          const group = get().catalog?.groups.find((g) => g.code === groupCode);
          if (!group) return null;
          return get().selections[group.id]?.[0] ?? null;
        },

        /** The quote/design body. Never carries `name` — save payloads add it. */
        buildInput: () => {
          const s = get();
          return {
            elevatorType: s.elevatorType,
            ...(s.ratedLoadKg !== null ? { ratedLoadKg: s.ratedLoadKg } : {}),
            widthMm: s.dimensions.widthMm,
            depthMm: s.dimensions.depthMm,
            heightMm: s.dimensions.heightMm,
            doorPlacements: s.doors.map(({ id, ...rest }) => rest),
            ...(s.cop ? { copPlacement: s.cop } : {}),
            // null = Montra's default; sent explicitly so a reset clears a saved layout.
            layout: s.layout ? s.effectiveLayout() : null,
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
      };
    },
    {
      name: DESIGN_STORAGE_KEY,
      version: 2,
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
          if (holdDesignStorage && key === DESIGN_STORAGE_KEY) return;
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
      // a stale price after a catalog or price-book change. History is per session.
      // While a shared design is on show, storage keeps the visitor's own design
      // (the stash): a reload or crash mid-preview can never replace it.
      partialize: (s) =>
        s.sharedPreview && previewStash ? previewStash : persistedSlice(s),
      // v1 designs predate elevator types: every one of them was a passenger lift.
      migrate: (persisted, version) =>
        (version < 2
          ? {
              ...(persisted as object),
              elevatorType: "PASSENGER",
              ratedLoadKg: null,
              designName: "",
              savedDesignId: null,
            }
          : persisted) as CabinDesignState,
      // Bring a stored design inside its type's (fallback) profile straight away,
      // so nothing out of profile is quoted before the API profiles arrive.
      merge: (persisted, current) => {
        const merged = { ...current, ...(persisted as Partial<CabinDesignState>) };
        const profile = profileIn(null, merged.elevatorType);
        const dimensions = clampDimensions(merged.dimensions, profile.limits);
        const doors = normaliseDoors(merged.doors ?? [], dimensions, profile);
        const load = Number(merged.ratedLoadKg);
        return {
          ...merged,
          // An unknown stored type falls back to a profile; the state must name it.
          elevatorType: profile.code,
          ratedLoadKg:
            merged.ratedLoadKg == null || !Number.isFinite(load)
              ? null
              : clamp(Math.round(load), MIN_RATED_LOAD_KG, MAX_RATED_LOAD_KG),
          dimensions,
          doors,
          cop: merged.cop ? fitCop(merged.cop, doors, dimensions) : merged.cop,
        };
      },
    },
  ),
);

/* ------------------------------------------------------------------ helpers */

function clamp(v: number, lo: number, hi: number) {
  return Math.min(Math.max(v, lo), Math.max(lo, hi));
}

/** The profile for `type`: the API's when loaded, else the fallback copy. */
function profileIn(
  profiles: ElevatorTypeProfile[] | null,
  type: ElevatorType | null | undefined,
): ElevatorTypeProfile {
  const code = type ?? "PASSENGER";
  return (
    profiles?.find((p) => p.code === code) ??
    FALLBACK_PROFILES.find((p) => p.code === code) ??
    FALLBACK_PROFILE
  );
}

function clampDimensions(
  d: Dimensions,
  limits: ElevatorTypeProfile["limits"],
): Dimensions {
  const fit = (v: number, lo: number, hi: number) =>
    clamp(Number.isFinite(v) ? Math.round(v) : lo, lo, hi);
  return {
    widthMm: fit(d.widthMm, limits.minWidthMm, limits.maxWidthMm),
    depthMm: fit(d.depthMm, limits.minDepthMm, limits.maxDepthMm),
    heightMm: fit(d.heightMm, limits.minHeightMm, limits.maxHeightMm),
  };
}

/** A door leaf within the profile and DOOR_HEADROOM_MM under the ceiling. */
function clampDoorHeight(
  heightMm: number,
  d: Dimensions,
  limits: ElevatorTypeProfile["limits"],
) {
  return Math.round(
    clamp(
      heightMm,
      limits.minDoorHeightMm,
      Math.min(limits.maxDoorHeightMm, d.heightMm - DOOR_HEADROOM_MM),
    ),
  );
}

/**
 * Bring doors inside a profile: at most `maxDoors`, widths and heights in range,
 * openings the type offers, then re-seated on the walls. A door that no longer
 * fits at the type's minimum width is dropped.
 */
function normaliseDoors(
  doors: DoorPlacement[],
  d: Dimensions,
  profile: ElevatorTypeProfile,
): DoorPlacement[] {
  const l = profile.limits;
  const shaped = doors.slice(0, l.maxDoors).map((door) => ({
    ...door,
    widthMm: Math.round(clamp(door.widthMm, l.minDoorWidthMm, l.maxDoorWidthMm)),
    heightMm: clampDoorHeight(
      door.heightMm ?? profile.defaults.doorHeightMm,
      d,
      l,
    ),
    opening:
      door.opening && profile.openings.includes(door.opening)
        ? door.opening
        : profile.defaults.opening,
  }));
  return fitDoors(shaped, d).filter((door) => door.widthMm >= l.minDoorWidthMm);
}

/**
 * A new door for `wall` near `offsetMm`, shaped by the profile (and opening
 * like the existing doors when they all agree); null when the
 * type allows no more doors or the wall has no room at the minimum width.
 */
function placeDoor(
  wall: WallId,
  offsetMm: number,
  widthMm: number | undefined,
  doors: DoorPlacement[],
  d: Dimensions,
  profile: ElevatorTypeProfile,
): DoorPlacement | null {
  const l = profile.limits;
  if (doors.length >= l.maxDoors) return null;
  const width = clamp(
    widthMm ?? profile.defaults.doorWidthMm,
    l.minDoorWidthMm,
    l.maxDoorWidthMm,
  );
  const slot = findDoorSlot(wall, offsetMm + width / 2, width, doors, d);
  if (!slot || slot.widthMm < l.minDoorWidthMm) return null;
  return {
    id: nextDoorId(),
    wall,
    ...slot,
    heightMm: clampDoorHeight(profile.defaults.doorHeightMm, d, l),
    opening: sharedOpening(doors, profile) ?? profile.defaults.opening,
  };
}

/** The opening every existing door shares, when the type offers it — a new door matches it. */
function sharedOpening(doors: DoorPlacement[], profile: ElevatorTypeProfile): DoorOpening | null {
  const first = doors[0]?.opening;
  if (!first || !profile.openings.includes(first)) return null;
  return doors.every((d) => d.opening === first) ? first : null;
}

/** `doors` plus a default door centred on the front wall, when one fits. */
function withDefaultDoor(
  doors: DoorPlacement[],
  d: Dimensions,
  profile: ElevatorTypeProfile,
): DoorPlacement[] {
  const width = profile.defaults.doorWidthMm;
  const door = placeDoor("FRONT", d.widthMm / 2 - width / 2, width, doors, d, profile);
  return door ? [...doors, door] : doors;
}

function snapshotOf(s: DesignSnapshot): DesignSnapshot {
  return {
    elevatorType: s.elevatorType,
    ratedLoadKg: s.ratedLoadKg,
    dimensions: s.dimensions,
    doors: s.doors,
    selections: s.selections,
    cop: s.cop,
    modelId: s.modelId,
    layout: s.layout,
    layoutPlaced: s.layoutPlaced,
  };
}

/** The layout's design choices on top of a recommended placement, or null when it has none. */
function designOnlyLayout(layout: CabinLayout | null): CabinLayout | null {
  if (!layout || !hasDesignChoices(layout)) return null;
  return { ...layout, ...designFieldsOf(layout) };
}

/** `layout.walls` with one wall's treatment replaced (a plain one drops the wall). */
function withWall(layout: CabinLayout, wall: WallId, next: WallTreatment): LayoutDesign["walls"] {
  const walls = { ...(layout.walls ?? {}) };
  const plain = !next.optionId && !next.split && !next.glass && !next.panels && !next.rail;
  if (plain) delete walls[wall];
  else walls[wall] = { ...NO_TREATMENT, ...next };
  return walls;
}

/**
 * A mirror re-shaped for a new mirror shape: full height runs skirting to
 * ceiling, a strip is a narrow vertical one; leaving full height goes back to
 * the usual band above the handrail. Never moves it to another wall.
 */
function shapeMirror(m: MirrorPlacement, shape: MirrorShape, from: MirrorShape, layout: CabinLayout, d: Dimensions): MirrorPlacement {
  if (shape === "FULL_HEIGHT") return fullHeightMirror(m, layout, d.heightMm);
  if (shape === "STRIP") {
    const widthMm = Math.min(m.widthMm, STRIP_MIRROR_MM);
    return { ...m, widthMm, offsetMm: Math.round(m.offsetMm + (m.widthMm - widthMm) / 2) };
  }
  if (from === "FULL_HEIGHT") {
    const bottomMm = Math.max(Math.round(d.heightMm * 0.38), layout.handrail.heightMm + 60);
    return { ...m, bottomMm, heightMm: Math.round(d.heightMm * 0.88) - bottomMm };
  }
  if (from === "STRIP") {
    const len = wallLengthMm(m.wall, d);
    const widthMm = Math.round(Math.min(len * 0.6, Math.max(m.widthMm, 700)));
    return { ...m, widthMm, offsetMm: Math.round(Math.max(0, m.offsetMm + (m.widthMm - widthMm) / 2)) };
  }
  return m;
}

/** The code of the option chosen for a render slot ("" when none). */
function pickBySlotCode(s: Pick<CabinDesignState, "catalog" | "selections">, slot: "COP"): string {
  const group = groupForSlot(s.catalog, slot);
  const id = group && s.selections[group.id]?.[0];
  return group?.options.find((o) => o.id === id)?.code ?? "";
}
