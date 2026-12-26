/**
 * Turns an item's raw `specifications` JSON into the rows worth showing a buyer.
 *
 * Most of the production catalogue was scraped and machine-parsed
 * (`scripts/catalog-import`), and the parser left three kinds of noise in the
 * spec map:
 *   - `model`   — the English product name, echoed verbatim;
 *   - `brand`   — the brand, already shown on its own line;
 *   - `variant` — the first bare number in the name ("0100", "2024", "11"
 *                 out of "11:9"), with no unit and no meaning;
 * plus unit-keyed measurements (`mm`, `kg`, `hp`, `amp`, `volt`, `cm`,
 * `meter`) that are right most of the time but not always: "انفرتر 7.5 كيلو
 * وات" was stored as `kg: 7.5` because "كيلو" matched the kilogram unit.
 *
 * `realSpecs` drops the noise and keeps a measurement only when the product's
 * own name states that number next to that exact unit — so nothing reaches the
 * page (or the JSON-LD) that the product name does not already back up.
 * Admin-entered specs with descriptive keys pass through untouched, labelled
 * in Arabic when the key is a known one and shown as typed otherwise.
 */

export type SpecLocale = "ar" | "en";

export interface SpecItemInput {
  name: string;
  nameAr?: string | null;
  brand?: string | null;
}

export interface SpecRow {
  key: string;
  label: string;
  value: string;
}

type Label = { ar: string; en: string };

/** Unit axes the catalogue parser emits: the key is the unit itself. */
const UNIT_AXES: Record<string, { label: Label; unit: Label; pattern: string }> = {
  mm: { label: { ar: "المقاس", en: "Size" }, unit: { ar: "مم", en: "mm" }, pattern: "(?:مم|ملم|mm)" },
  cm: { label: { ar: "المقاس", en: "Size" }, unit: { ar: "سم", en: "cm" }, pattern: "(?:سم|cm)" },
  kg: { label: { ar: "الحمولة", en: "Load" }, unit: { ar: "كجم", en: "kg" }, pattern: "(?:كجم|كغ|kg|ك)" },
  hp: { label: { ar: "القدرة", en: "Power" }, unit: { ar: "حصان", en: "HP" }, pattern: "(?:حصان|hp)" },
  amp: { label: { ar: "التيار", en: "Current" }, unit: { ar: "أمبير", en: "A" }, pattern: "(?:أمبير|امبير|a)" },
  volt: { label: { ar: "الجهد", en: "Voltage" }, unit: { ar: "فولت", en: "V" }, pattern: "(?:فولت|v)" },
  meter: { label: { ar: "الطول", en: "Length" }, unit: { ar: "متر", en: "m" }, pattern: "(?:متر|m)" },
};

const KG_WEIGHT_LABEL: Label = { ar: "الوزن", en: "Weight" };
const isMachine = (item: SpecItemInput) =>
  /ماكينة|ماكينه|machine|حمولة/i.test(`${item.nameAr ?? ""} ${item.name}`);

/** Parser keys that never carry buyer-facing information. */
const ARTIFACT_KEYS = new Set(["variant"]);

/** The brand under any of its names: the page has its own line for it, which leads to the brand. */
const BRAND_KEYS = new Set(["brand", "الماركة", "العلامةالتجارية"]);

/** Arabic labels for descriptive keys (matched case/underscore-insensitively). */
const KEY_LABELS: Record<string, Label> = {
  capacity: { ar: "السعة", en: "Capacity" },
  load: { ar: "الحمولة", en: "Load" },
  power: { ar: "القدرة", en: "Power" },
  voltage: { ar: "الجهد", en: "Voltage" },
  current: { ar: "التيار", en: "Current" },
  origin: { ar: "بلد المنشأ", en: "Origin" },
  country: { ar: "بلد المنشأ", en: "Origin" },
  speed: { ar: "السرعة", en: "Speed" },
  maxspeed: { ar: "أقصى سرعة", en: "Max speed" },
  dimensions: { ar: "الأبعاد", en: "Dimensions" },
  size: { ar: "المقاس", en: "Size" },
  width: { ar: "العرض", en: "Width" },
  height: { ar: "الارتفاع", en: "Height" },
  length: { ar: "الطول", en: "Length" },
  depth: { ar: "العمق", en: "Depth" },
  weight: { ar: "الوزن", en: "Weight" },
  diameter: { ar: "القطر", en: "Diameter" },
  material: { ar: "الخامة", en: "Material" },
  color: { ar: "اللون", en: "Color" },
  finish: { ar: "التشطيب", en: "Finish" },
  type: { ar: "النوع", en: "Type" },
  model: { ar: "الموديل", en: "Model" },
  brand: { ar: "العلامة التجارية", en: "Brand" },
  floors: { ar: "عدد الأدوار", en: "Floors" },
  stops: { ar: "عدد الوقفات", en: "Stops" },
  doortype: { ar: "نوع الباب", en: "Door type" },
  machinetype: { ar: "نوع الماكينة", en: "Machine type" },
  controltype: { ar: "نوع التحكم", en: "Control type" },
  phase: { ar: "عدد الفازات", en: "Phase" },
  frequency: { ar: "التردد", en: "Frequency" },
  display: { ar: "الشاشة", en: "Display" },
  buttons: { ar: "الأزرار", en: "Buttons" },
  features: { ar: "المميزات", en: "Features" },
  quantity: { ar: "الكمية في العبوة", en: "Pack quantity" },
  unit: { ar: "وحدة البيع", en: "Unit" },
  cores: { ar: "عدد الأسلاك", en: "Cores" },
  compatiblewith: { ar: "متوافق مع", en: "Compatible with" },
};

/** Enum-style values (seed data and admin entries) with an Arabic rendering. */
const VALUE_AR: Record<string, string> = {
  japan: "اليابان",
  china: "الصين",
  italy: "إيطاليا",
  germany: "ألمانيا",
  turkey: "تركيا",
  spain: "إسبانيا",
  korea: "كوريا",
  usa: "الولايات المتحدة",
  europe: "أوروبا",
  egypt: "مصر",
  gearless: "بدون جير (Gearless)",
  geared: "بجير (Geared)",
  automatic: "أوتوماتيك",
  semi_automatic: "نصف أوتوماتيك",
  true: "نعم",
  false: "لا",
};

const normKey = (k: string) => k.toLowerCase().replace(/[\s_-]+/g, "");
const normText = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function stringify(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (Array.isArray(value)) {
    const parts = value
      .filter((v) => typeof v === "string" || typeof v === "number")
      .map((v) => String(v).trim())
      .filter(Boolean);
    return parts.length ? parts.join("، ") : null;
  }
  if (typeof value === "object") return null;
  const s = String(value).replace(/\s+/g, " ").trim();
  return s || null;
}

/** True when the product name states `value` right next to the axis unit. */
function nameBacksMeasurement(item: SpecItemInput, value: string, unitPattern: string): boolean {
  const re = new RegExp(`(?<![\\d.])${escapeRe(value)}\\s*${unitPattern}(?![\\p{L}])`, "iu");
  return [item.nameAr, item.name].some((n) => typeof n === "string" && re.test(n));
}

export function realSpecs(
  specs: Record<string, unknown> | null | undefined,
  item: SpecItemInput,
  locale: SpecLocale = "ar",
): SpecRow[] {
  if (!specs || typeof specs !== "object" || Array.isArray(specs)) return [];

  const names = new Set(
    [item.name, item.nameAr].filter((n): n is string => Boolean(n?.trim())).map(normText),
  );
  const brand = item.brand?.trim() ? normText(item.brand) : null;
  const rows: SpecRow[] = [];
  const seen = new Set<string>();

  for (const [rawKey, rawValue] of Object.entries(specs)) {
    const key = rawKey?.trim();
    if (!key) continue;
    const nk = normKey(key);
    if (ARTIFACT_KEYS.has(nk)) continue;

    const value = stringify(rawValue);
    if (!value) continue;

    // Restating the product name (the parser's `model`) or the brand already
    // on the page adds nothing.
    if (names.has(normText(value))) continue;
    if (BRAND_KEYS.has(nk) && brand !== null) continue;
    if (brand !== null && normText(value) === brand) continue;

    let label: string;
    let display = value;
    const axis = UNIT_AXES[key.toLowerCase()];
    if (axis) {
      // Parser measurements are bare numbers; keep one only when the name
      // itself says "<number> <unit>".
      if (!/^\d+(?:\.\d+)?$/.test(value)) continue;
      if (!nameBacksMeasurement(item, value, axis.pattern)) continue;
      label = axis.label[locale];
      // A kilogram figure is the rated load on a machine but the net weight
      // on anything else ("زيت موتور 4 كجم").
      if (key.toLowerCase() === "kg" && !isMachine(item)) label = KG_WEIGHT_LABEL[locale];
      display = `${value} ${axis.unit[locale]}`;
    } else {
      label = KEY_LABELS[nk]?.[locale] ?? key;
      if (locale === "ar") display = VALUE_AR[value.toLowerCase()] ?? value;
    }

    const dedupe = `${label}|${display}`;
    if (seen.has(dedupe)) continue;
    seen.add(dedupe);
    rows.push({ key, label, value: display });
  }

  return rows;
}
