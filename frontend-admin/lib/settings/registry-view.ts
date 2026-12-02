/**
 * Pure helpers for the unified «الإعدادات» screen. The backend registry
 * (backend/src/settings/settings-registry.ts) is the source of truth: these
 * only search, group and pre-validate what GET /admin/settings/all returns,
 * mirroring the backend's checks so the admin sees an error before saving.
 */

export interface RegistryOption {
  value: string;
  labelAr: string;
  labelEn: string;
}

export interface RegistryDefinition {
  key: string;
  tab: string | null;
  domain: string;
  type: string;
  label: string;
  description: string | null;
  labelEn: string | null;
  descriptionEn: string | null;
  placeholder: string | null;
  min?: number | null;
  max?: number | null;
  defaultValue?: string;
  options?: RegistryOption[] | null;
  profitSwitch?: boolean;
  profitOffValue?: string | null;
  adminHref?: string | null;
}

export interface RegistryDomain {
  id: string;
  labelAr: string;
  labelEn: string;
  descriptionAr: string;
  descriptionEn: string;
}

/** Arabic letters folded so «أ/إ/آ → ا», «ة → ه», «ى → ي» and tashkeel is ignored. */
export function normalizeSearch(text: string): string {
  return text
    .toLowerCase()
    .replace(/[ً-ْـ]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .trim();
}

/** Every whitespace-separated term must appear in the key, a label or a description (either language). */
export function matchesSearch(definition: RegistryDefinition, query: string): boolean {
  const terms = normalizeSearch(query).split(/\s+/).filter(Boolean);
  if (terms.length === 0) return true;
  const haystack = normalizeSearch(
    [
      definition.key,
      definition.label,
      definition.labelEn ?? "",
      definition.description ?? "",
      definition.descriptionEn ?? "",
    ].join(" "),
  );
  return terms.every((term) => haystack.includes(term));
}

export function isProfitSwitchOn(definition: RegistryDefinition, value: string | undefined): boolean {
  if (!definition.profitSwitch) return false;
  const v = (value ?? "").trim();
  if (v === "") return false;
  const off = definition.profitOffValue ?? "0";
  if (definition.type === "number") return Number(v) !== Number(off);
  return v.toUpperCase() !== off.toUpperCase();
}

export interface DomainGroup {
  domain: RegistryDomain;
  definitions: RegistryDefinition[];
}

/** Definitions grouped in the backend's domain order; empty domains are dropped. */
export function groupByDomain(
  domains: RegistryDomain[],
  definitions: RegistryDefinition[],
  filter: (d: RegistryDefinition) => boolean = () => true,
): DomainGroup[] {
  return domains
    .map((domain) => ({
      domain,
      definitions: definitions.filter((d) => d.domain === domain.id && filter(d)),
    }))
    .filter((group) => group.definitions.length > 0);
}

/** Client-side copy of the backend type checks (empty is always valid). Returns an Arabic message or null. */
export function validateValue(definition: RegistryDefinition, value: string): string | null {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  switch (definition.type) {
    case "number": {
      const n = Number(trimmed);
      if (!Number.isFinite(n)) return "يجب أن تكون القيمة رقمًا";
      if (definition.min != null && n < definition.min) return `يجب ألا تقل القيمة عن ${definition.min}`;
      if (definition.max != null && n > definition.max) return `يجب ألا تزيد القيمة عن ${definition.max}`;
      return null;
    }
    case "boolean":
      return trimmed === "0" || trimmed === "1" ? null : "القيمة يجب أن تكون 0 أو 1";
    case "select":
      return (definition.options ?? []).some((o) => o.value === trimmed) ? null : "القيمة غير مسموح بها";
    case "json":
      try {
        JSON.parse(trimmed);
        return null;
      } catch {
        return "صيغة JSON غير صحيحة";
      }
    case "email":
      return /^[^@\s]+@[^@\s.]+\.[^@\s]+$/.test(trimmed) ? null : "صيغة البريد الإلكتروني غير صحيحة";
    case "phone":
      return /^\+?[\d\s()-]{7,20}$/.test(trimmed) ? null : "رقم الهاتف غير صحيح";
    default:
      return null;
  }
}

/** Keys whose value differs from the last saved one. */
export function dirtyKeys(values: Record<string, string>, saved: Record<string, string>): string[] {
  return Object.keys(values).filter((key) => (values[key] ?? "") !== (saved[key] ?? ""));
}

/** How a value is shown read-only (booleans and options by their label, long JSON shortened). */
export function displayValue(definition: RegistryDefinition, value: string | undefined, max = 80): string {
  const v = (value ?? "").trim();
  if (v === "") return "—";
  if (definition.type === "boolean") return v === "1" ? "مفعّل" : "متوقف";
  if (definition.type === "select") {
    const option = (definition.options ?? []).find((o) => o.value === v);
    if (option) return option.labelAr;
  }
  return v.length > max ? `${v.slice(0, max)}…` : v;
}
