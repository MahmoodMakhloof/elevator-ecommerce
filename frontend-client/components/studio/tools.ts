import {
  BedDouble,
  BrickWall,
  DoorClosed,
  DoorOpen,
  DraftingCompass,
  Gem,
  Grid2x2,
  House,
  LampCeiling,
  LayoutTemplate,
  Move3d,
  Package,
  PanelsTopLeft,
  Ruler,
  ShieldCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { StudioKey } from "@/lib/cabin/studio-i18n";
import type { StudioTool } from "@/lib/store/studioUi.store";
import type { ElevatorType } from "@/lib/cabin/types";
import { arPersons } from "@/lib/i18n/plural";

export interface ToolDef {
  id: StudioTool;
  icon: LucideIcon;
  label: StudioKey;
  hint: StudioKey;
  /** Under the icon in the desktop rail, where the whole name has no room. */
  short?: StudioKey;
  /** Only offered in Pro mode. */
  pro?: boolean;
}

/** The left-rail tools, in rail order. The rail and the inspector share this list. */
export const TOOLS: ToolDef[] = [
  { id: "references", icon: LayoutTemplate, label: "tool.references", hint: "hint.references" },
  { id: "size", icon: Ruler, label: "tool.size", hint: "hint.size" },
  { id: "doors", icon: DoorOpen, label: "tool.doors", hint: "hint.doors" },
  { id: "walls", icon: BrickWall, label: "tool.walls", hint: "hint.walls" },
  { id: "ceiling", icon: LampCeiling, label: "tool.ceiling", hint: "hint.ceiling" },
  { id: "floor", icon: Grid2x2, label: "tool.floor", hint: "hint.floor" },
  { id: "cop", icon: PanelsTopLeft, label: "tool.cop", hint: "hint.cop" },
  { id: "accessories", icon: Gem, label: "tool.accessories", hint: "hint.accessories" },
  { id: "layout", icon: Move3d, label: "tool.layout", hint: "hint.layout" },
  { id: "compliance", icon: ShieldCheck, label: "tool.compliance", short: "tool.complianceShort", hint: "hint.compliance" },
  { id: "landing", icon: DoorClosed, label: "tool.landing", hint: "hint.landing" },
  { id: "engineering", icon: DraftingCompass, label: "tool.engineering", hint: "hint.engineering", pro: true },
];

export const toolDef = (id: StudioTool): ToolDef => TOOLS.find((t) => t.id === id) ?? TOOLS[0];

export const ELEVATOR_TYPES: Array<{ id: ElevatorType; icon: LucideIcon; label: StudioKey }> = [
  { id: "PASSENGER", icon: Users, label: "type.PASSENGER" },
  { id: "BED", icon: BedDouble, label: "type.BED" },
  { id: "FREIGHT", icon: Package, label: "type.FREIGHT" },
  { id: "HOME", icon: House, label: "type.HOME" },
];

/** `fill('fit.persons', { n: 8 })` → "Fits 8 persons". */
export function fill(text: string, vars: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (_, k) => {
    // Arabic person counts agree with the number («شخص واحد», «شخصان», «5 أشخاص», «13 شخصًا»).
    if (k === "persons" && typeof vars.n === "number") return arPersons(vars.n);
    return String(vars[k] ?? "");
  });
}
