import type { CabinType, ControlType, DoorType, MachineType, OriginPreference } from "@/lib/types";

/**
 * Localized labels for the project specification enums.
 *
 * The create-project form carried these inline while the project page printed
 * the raw enum through `capitalize` — an Arabic page showing "Semi_automatic",
 * "Geared", "Plc". One source keeps the two screens in step.
 */
type Locale = "ar" | "en";

const pick = (locale: Locale, ar: string, en: string) => (locale === "ar" ? ar : en);

export function doorTypeOptions(locale: Locale): { value: DoorType; label: string }[] {
  return [
    { value: "SEMI_AUTOMATIC", label: pick(locale, "نصف أوتوماتيكي", "Semi-automatic") },
    { value: "AUTOMATIC", label: pick(locale, "أوتوماتيكي", "Automatic") },
  ];
}

export function machineTypeOptions(locale: Locale): { value: MachineType; label: string }[] {
  return [
    { value: "GEARED", label: pick(locale, "بتروس", "Geared") },
    { value: "GEARLESS", label: pick(locale, "بدون تروس", "Gearless") },
  ];
}

export function controlTypeOptions(locale: Locale): { value: ControlType; label: string }[] {
  return [
    { value: "PLC", label: "PLC" },
    { value: "MICROPROCESSOR", label: pick(locale, "معالج دقيق", "Microprocessor") },
  ];
}

export function cabinTypeOptions(locale: Locale): { value: CabinType; label: string }[] {
  return [
    { value: "STAINLESS", label: pick(locale, "ستانلس ستيل", "Stainless") },
    { value: "WOOD", label: pick(locale, "خشب", "Wood") },
    { value: "CUSTOM", label: pick(locale, "مخصص", "Custom") },
  ];
}

export function originOptions(locale: Locale): { value: OriginPreference; label: string }[] {
  return [
    { value: "EGYPT", label: pick(locale, "مصر", "Egypt") },
    { value: "TURKEY", label: pick(locale, "تركيا", "Turkey") },
    { value: "CHINA", label: pick(locale, "الصين", "China") },
    { value: "EUROPE", label: pick(locale, "أوروبا", "Europe") },
    { value: "ITALY", label: pick(locale, "إيطاليا", "Italy") },
    { value: "OTHER", label: pick(locale, "أخرى", "Other") },
  ];
}

/** Label for one stored enum value; unknown values fall back to the raw code. */
function labelFrom<T extends string>(
  options: { value: T; label: string }[],
  value: string | null | undefined,
): string {
  if (!value) return "—";
  return options.find((o) => o.value === value)?.label ?? value;
}

export const doorTypeLabel = (v: string | null | undefined, locale: Locale) =>
  labelFrom(doorTypeOptions(locale), v);
export const machineTypeLabel = (v: string | null | undefined, locale: Locale) =>
  labelFrom(machineTypeOptions(locale), v);
export const controlTypeLabel = (v: string | null | undefined, locale: Locale) =>
  labelFrom(controlTypeOptions(locale), v);
export const cabinTypeLabel = (v: string | null | undefined, locale: Locale) =>
  labelFrom(cabinTypeOptions(locale), v);
export const originLabel = (v: string | null | undefined, locale: Locale) =>
  labelFrom(originOptions(locale), v);

/** "1000 كجم" / "1000 kg" */
export const capacityLabel = (kg: number | string, locale: Locale) =>
  `${kg} ${pick(locale, "كجم", "kg")}`;

/** "1 م/ث" / "1 m/s" */
export const speedLabel = (mps: number | string, locale: Locale) =>
  `${mps} ${pick(locale, "م/ث", "m/s")}`;
