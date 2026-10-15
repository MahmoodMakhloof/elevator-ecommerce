/**
 * "Compare with saved": what changed between the design as last saved and the
 * design on screen, as a short bilingual list. Pure.
 */
import type { CopPlacement, DoorPlacement, WallId } from "./geometry";
import { LIGHT_KELVIN, WALLS_ORDER, type CabinLayout, type WallTreatment } from "./layout";
import type { CabinCatalog, ElevatorType } from "./types";

type Text = { ar: string; en: string };

/** The parts of a design the comparison reads (a CabinDesignInput fits). */
export interface DiffDesign {
  name?: string | null;
  elevatorType?: ElevatorType | null;
  ratedLoadKg?: number | null;
  widthMm: number;
  depthMm: number;
  heightMm: number;
  doorPlacements: Array<Omit<DoorPlacement, "id"> & { id?: string }>;
  copPlacement?: CopPlacement | null;
  layout?: CabinLayout | null;
  optionIds: string[];
}

export interface DiffItem {
  key: string;
  label: Text;
  before: Text;
  after: Text;
}

const W_AR: Record<WallId, string> = { FRONT: "أمامي", BACK: "خلفي", LEFT: "شمال", RIGHT: "يمين" };
const W_EN: Record<WallId, string> = { FRONT: "front", BACK: "back", LEFT: "left", RIGHT: "right" };
const WALL_LABEL: Record<WallId, Text> = {
  FRONT: { ar: "الحيطة الأمامية", en: "Front wall" },
  BACK: { ar: "الحيطة الخلفية", en: "Back wall" },
  LEFT: { ar: "الحيطة الشمال", en: "Left wall" },
  RIGHT: { ar: "الحيطة اليمين", en: "Right wall" },
};
const TYPE: Record<ElevatorType, Text> = {
  PASSENGER: { ar: "ركاب", en: "Passenger" },
  BED: { ar: "أسرّة", en: "Bed" },
  FREIGHT: { ar: "بضائع", en: "Freight" },
  HOME: { ar: "منزلي", en: "Home" },
};
const same = (t: string): Text => ({ ar: t, en: t });
const NONE: Text = { ar: "—", en: "—" };

function optionNames(catalog: CabinCatalog | null) {
  const byId = new Map<string, { name: string; nameAr: string; group: string }>();
  for (const g of catalog?.groups ?? [])
    for (const o of g.options) byId.set(o.id, { name: o.name, nameAr: o.nameAr || o.name, group: g.id });
  return (id: string | null | undefined): Text => {
    if (!id) return NONE;
    const o = byId.get(id);
    return o ? { ar: o.nameAr, en: o.name } : same(id);
  };
}

function doorsText(doors: DiffDesign["doorPlacements"]): Text {
  if (!doors.length) return NONE;
  return {
    ar: doors.map((d) => `${W_AR[d.wall]} ${d.widthMm} مم @${d.offsetMm}`).join("، "),
    en: doors.map((d) => `${W_EN[d.wall]} ${d.widthMm} mm @${d.offsetMm}`).join(", "),
  };
}

function treatmentText(t: WallTreatment | undefined, name: (id: string | null | undefined) => Text): Text {
  if (!t) return { ar: "التشطيب الأساسي", en: "Main finish" };
  if (t.glass) return { ar: "زجاج بانورامي", en: "Panoramic glass" };
  const own = t.optionId ? name(t.optionId) : { ar: "التشطيب الأساسي", en: "Main finish" };
  if (!t.split) return own;
  const lower = t.split.lowerOptionId ? name(t.split.lowerOptionId) : { ar: "الأساسي", en: "main" };
  return {
    ar: `${own.ar} فوق ${lower.ar} (${t.split.heightMm} مم)`,
    en: `${own.en} over ${lower.en} (${t.split.heightMm} mm)`,
  };
}

/** Every difference, in the order the studio's tools run (size → doors → finishes → fixtures). */
export function diffDesigns(saved: DiffDesign, current: DiffDesign, catalog: CabinCatalog | null): DiffItem[] {
  const out: DiffItem[] = [];
  const name = optionNames(catalog);
  const push = (key: string, label: Text, before: Text, after: Text) => {
    if (before.en !== after.en || before.ar !== after.ar) out.push({ key, label, before, after });
  };

  push("name", { ar: "الاسم", en: "Name" }, same(saved.name?.trim() || "—"), same(current.name?.trim() || "—"));
  push(
    "type",
    { ar: "نوع المصعد", en: "Lift type" },
    TYPE[saved.elevatorType ?? "PASSENGER"],
    TYPE[current.elevatorType ?? "PASSENGER"],
  );
  const size = (d: DiffDesign) => same(`${d.widthMm} × ${d.depthMm} × ${d.heightMm}`);
  push("size", { ar: "المقاس (مم)", en: "Size (mm)" }, size(saved), size(current));
  const load = (d: DiffDesign): Text => (d.ratedLoadKg == null ? { ar: "تلقائي", en: "Automatic" } : { ar: `${d.ratedLoadKg} كجم`, en: `${d.ratedLoadKg} kg` });
  push("load", { ar: "الحمولة", en: "Rated load" }, load(saved), load(current));
  push("doors", { ar: "الأبواب", en: "Doors" }, doorsText(saved.doorPlacements), doorsText(current.doorPlacements));
  const cop = (d: DiffDesign): Text =>
    d.copPlacement
      ? { ar: `${W_AR[d.copPlacement.wall]} @${d.copPlacement.offsetMm}`, en: `${W_EN[d.copPlacement.wall]} @${d.copPlacement.offsetMm}` }
      : NONE;
  push("copPlacement", { ar: "مكان اللوحة", en: "Panel position" }, cop(saved), cop(current));

  // Selections, group by group.
  for (const group of catalog?.groups ?? []) {
    const pick = (d: DiffDesign): Text => {
      const ids = d.optionIds.filter((id) => group.options.some((o) => o.id === id));
      if (!ids.length) return NONE;
      const names = ids.map(name);
      return { ar: names.map((n) => n.ar).join("، "), en: names.map((n) => n.en).join(", ") };
    };
    push(`group:${group.id}`, { ar: group.nameAr || group.name, en: group.name }, pick(saved), pick(current));
  }

  // Design-control fields.
  const ls = saved.layout ?? null;
  const lc = current.layout ?? null;
  for (const wall of WALLS_ORDER) {
    push(
      `wall:${wall}`,
      WALL_LABEL[wall],
      treatmentText(ls?.walls?.[wall], name),
      treatmentText(lc?.walls?.[wall], name),
    );
  }
  const light = (l: CabinLayout | null): Text =>
    l?.lighting
      ? {
          ar: `${LIGHT_KELVIN[l.lighting.temperature]}K · ${l.lighting.brightness}%${l.lighting.cove ? " · إضاءة مخفية" : ""}`,
          en: `${LIGHT_KELVIN[l.lighting.temperature]}K · ${l.lighting.brightness}%${l.lighting.cove ? " · cove" : ""}`,
        }
      : { ar: "إضاءة السقف", en: "Ceiling's own" };
  push("lighting", { ar: "الإضاءة", en: "Lighting" }, light(ls), light(lc));
  const copD = (l: CabinLayout | null): Text =>
    l?.cop ? same(`${l.cop.buttons} · ${l.cop.display}${l.cop.braille ? " · Braille" : ""}`) : NONE;
  push("copDetails", { ar: "تفاصيل اللوحة", en: "Panel details" }, copD(ls), copD(lc));
  push("doorFinish", { ar: "تشطيب الباب من جوه", en: "Door inside finish" }, name(ls?.doorFinishOptionId), name(lc?.doorFinishOptionId));
  push("skirtingFinish", { ar: "تشطيب الوزرة", en: "Skirting finish" }, name(ls?.skirtingOptionId), name(lc?.skirtingOptionId));
  const rail = (l: CabinLayout | null): Text =>
    l && l.handrail.walls.length
      ? {
          ar: `${l.handrail.walls.map((w) => W_AR[w]).join("، ")} · ${l.handrail.heightMm} مم`,
          en: `${l.handrail.walls.map((w) => W_EN[w]).join(", ")} · ${l.handrail.heightMm} mm`,
        }
      : NONE;
  push("handrail", { ar: "الدرابزين", en: "Handrail" }, rail(ls), rail(lc));
  const mirror = (l: CabinLayout | null): Text =>
    l?.mirror ? { ar: `${W_AR[l.mirror.wall]} ${l.mirror.widthMm} مم`, en: `${W_EN[l.mirror.wall]} ${l.mirror.widthMm} mm` } : NONE;
  push("mirror", { ar: "المراية", en: "Mirror" }, mirror(ls), mirror(lc));
  const panel = (l: CabinLayout | null): Text =>
    l?.featurePanel
      ? { ar: `${W_AR[l.featurePanel.wall]} ${l.featurePanel.widthMm} مم`, en: `${W_EN[l.featurePanel.wall]} ${l.featurePanel.widthMm} mm` }
      : NONE;
  push("featurePanel", { ar: "البانوه الديكوري", en: "Feature panel" }, panel(ls), panel(lc));
  const skirting = (l: CabinLayout | null): Text => (l ? { ar: `${l.skirtingMm} مم`, en: `${l.skirtingMm} mm` } : NONE);
  push("skirting", { ar: "ارتفاع الوزرة", en: "Skirting height" }, skirting(ls), skirting(lc));
  return out;
}
