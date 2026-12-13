/** Founding partners («الشركاء المؤسسون»): shapes of GET /admin/founding and the setting keys it edits. */
export type FoundingKind = "SUPPLIER" | "FACTORY";

export interface FoundingOverview {
  config: { enabled: boolean; autoAssign: boolean; maxSuppliers: number; maxFactories: number; supplierMonths: number; factoryMonths: number };
  counters: Array<{ kind: FoundingKind; countryCode: string; used: number; total: number }>;
  partners: Array<{ traderId: string; companyName: string; countryCode: string; kind: FoundingKind; since: string | null; until: string | null; auto: boolean }>;
  candidates: Array<{ traderId: string; companyName: string; countryCode: string; kind: FoundingKind }>;
}

export const FOUNDING_KIND_AR: Record<FoundingKind, string> = { SUPPLIER: "مورد", FACTORY: "مصنع" };

/** Registry keys the page edits (docs/SETTINGS.md); each has an Arabic label and bounds in the backend registry. */
export const FOUNDING_KEYS = {
  enabled: "founding.enabled",
  autoAssign: "founding.autoAssign",
  maxSuppliers: "founding.maxSuppliers",
  maxFactories: "founding.maxFactories",
  supplierMonths: "founding.supplierMonths",
  factoryMonths: "founding.factoryMonths",
} as const;

export const FOUNDING_NUMBER_FIELDS: Array<{ key: string; label: string; hint: string; min: number; max: number }> = [
  { key: FOUNDING_KEYS.maxSuppliers, label: "عدد الموردين المؤسسين في كل دولة", hint: "المنح اليدوي والتلقائي يستهلكان المقاعد، وسحب الصفة يُفرغ مقعدًا.", min: 0, max: 1000 },
  { key: FOUNDING_KEYS.maxFactories, label: "عدد المصانع المؤسسة في كل دولة", hint: "", min: 0, max: 1000 },
  { key: FOUNDING_KEYS.supplierMonths, label: "اشتراك المورد المؤسس المجاني (شهور)", hint: "باقة السوق المفتوح مجانًا، ثم يعود لخطته العادية.", min: 1, max: 60 },
  { key: FOUNDING_KEYS.factoryMonths, label: "مدة صفة المصنع المؤسس (شهور)", hint: "تُسجَّل نهايتها للاشتراك المستقبلي ولا تغيّر الأولوية أو الشارة.", min: 1, max: 60 },
];
