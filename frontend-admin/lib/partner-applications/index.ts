/**
 * Supplier / cabin-factory join applications ("طلبات الانضمام").
 * Types mirror GET/PATCH /admin/partner-applications; helpers are pure so the
 * review queue and the two create pages share one prefill contract.
 */

export type PartnerApplicationKind = "SUPPLIER" | "CABIN_FACTORY";
export type PartnerApplicationStatus = "NEW" | "CONTACTED" | "APPROVED" | "REJECTED";

export const PARTNER_APPLICATION_STATUSES: readonly PartnerApplicationStatus[] = [
  "NEW", "CONTACTED", "APPROVED", "REJECTED",
];
export const PARTNER_APPLICATION_KINDS: readonly PartnerApplicationKind[] = ["SUPPLIER", "CABIN_FACTORY"];

/** Queue wording (colloquial, as the team says it). Badges elsewhere use lib/i18n. */
export const PARTNER_STATUS_LABELS: Record<PartnerApplicationStatus, string> = {
  NEW: "جديدة",
  CONTACTED: "تم التواصل",
  APPROVED: "اتقبلت",
  REJECTED: "اترفضت",
};
export const PARTNER_KIND_LABELS: Record<PartnerApplicationKind, string> = {
  SUPPLIER: "مورد",
  CABIN_FACTORY: "مصنع كبائن",
};

export const PARTNER_NOTES_MAX = 1000;

export interface PartnerApplication {
  id: string;
  reference: string;
  kind: PartnerApplicationKind;
  companyName: string;
  contactName: string;
  phone: string;
  email: string | null;
  governorate: string;
  city: string | null;
  commercialRecord: string | null;
  specialties: string | null;
  message: string | null;
  /** Where the business works (ISO2); older rows default to EG. */
  countryCode?: string;
  /** Open-market categories the applicant sells. */
  categoryIds?: string[] | null;
  /** Countries it exports to (ISO2). */
  servedCountries?: string[] | null;
  /** Set when the applicant proved the phone with a WhatsApp code (business app). */
  phoneVerifiedAt?: string | null;
  /** The trader account created on approval. */
  traderId?: string | null;
  status: PartnerApplicationStatus;
  adminNotes: string | null;
  reviewedAt: string | null;
  reviewedBy: { id: string; name: string } | null;
  createdAt: string;
  updatedAt: string;
}

export interface PartnerApplicationListParams {
  status?: PartnerApplicationStatus;
  kind?: PartnerApplicationKind;
  countryCode?: string;
  page?: number;
  limit?: number;
}

export interface PartnerApplicationPage {
  items: PartnerApplication[];
  total: number;
  counts: Record<PartnerApplicationStatus, number>;
}

export interface UpdatePartnerApplicationInput {
  status?: PartnerApplicationStatus;
  adminNotes?: string;
}

const EASTERN_DIGITS = /[٠-٩۰-۹]/g;

/** Arabic/Persian digits → Latin, then digits only. */
function digitsOnly(value: string): string {
  return value
    .replace(EASTERN_DIGITS, (d) => String((d.charCodeAt(0) & 0xf) % 10))
    .replace(/\D/g, "");
}

/**
 * wa.me wants the international number without "+": 01xxxxxxxxx → 201xxxxxxxxx.
 * Already-international numbers (20…, 0020…) pass through; null when empty.
 */
export function toWhatsAppNumber(phone: string | null | undefined): string | null {
  if (!phone) return null;
  let d = digitsOnly(phone);
  if (d.startsWith("0020")) d = d.slice(2);
  if (/^01\d{9}$/.test(d)) return `2${d}`;
  return d || null;
}

export function whatsAppHref(phone: string | null | undefined): string | null {
  const n = toWhatsAppNumber(phone);
  return n ? `https://wa.me/${n}` : null;
}

/** Fields the create pages accept from the query string. Never a password. */
export const PREFILL_FIELDS = [
  "name", "email", "phone", "companyName", "city", "governorate", "commercialRecord",
  "countryCode", "categoryIds", "servedCountries",
] as const;
export type PrefillField = (typeof PREFILL_FIELDS)[number];

/** Where "إنشاء الحساب" goes for this application, with the form prefilled. */
export function createAccountHref(app: PartnerApplication): string {
  const base = app.kind === "CABIN_FACTORY" ? "/dashboard/cabin-manufacturers/new" : "/dashboard/traders/new";
  const values: Record<string, string | null> = {
    applicationId: app.id,
    reference: app.reference,
    name: app.contactName,
    email: app.email,
    phone: app.phone,
    companyName: app.companyName,
    city: app.city,
    governorate: app.governorate,
    commercialRecord: app.commercialRecord,
    countryCode: app.countryCode ?? null,
    categoryIds: app.categoryIds?.length ? app.categoryIds.join(",") : null,
    servedCountries: app.servedCountries?.length ? app.servedCountries.join(",") : null,
  };
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) if (value) qs.set(key, value);
  return `${base}?${qs.toString()}`;
}

export interface PartnerPrefill {
  applicationId: string | null;
  /** Reference, else company name — whatever identifies the application to the admin. */
  source: string | null;
  defaults: Partial<Record<PrefillField, string>>;
}

/** Reads createAccountHref's query back. Unknown keys (e.g. password) are ignored. */
export function readPartnerPrefill(params: { get(key: string): string | null }): PartnerPrefill {
  const defaults: Partial<Record<PrefillField, string>> = {};
  for (const field of PREFILL_FIELDS) {
    const value = params.get(field)?.trim();
    if (value) defaults[field] = value;
  }
  const applicationId = params.get("applicationId")?.trim() || null;
  const source = params.get("reference")?.trim() || defaults.companyName || null;
  return { applicationId, source, defaults };
}

/** Appends a rejection reason to the existing notes, within the API's length cap. */
export function notesWithRejection(existing: string | null | undefined, reason: string): string {
  const line = `سبب الرفض: ${reason.trim()}`;
  const prev = existing?.trim();
  return (prev ? `${prev}\n${line}` : line).slice(0, PARTNER_NOTES_MAX);
}

/** "a,b" (prefill query value) → ["a", "b"]; empty → []. */
export function splitList(value: string | null | undefined): string[] {
  return (value ?? "").split(",").map((v) => v.trim()).filter(Boolean);
}
