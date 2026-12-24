/**
 * Fault-code library admin API (backend/src/fault-codes/fault-codes.controller.ts, docs/FAULT_CODES.md).
 * Own axios instance with the admin session headers (same pattern as lib/growth-qr.ts).
 */
import axios from "axios";

const API_URL = (typeof window === "undefined" ? process.env.API_URL : null) || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422/api/v1";

const http = axios.create({
  baseURL: API_URL,
  timeout: 60_000,
  withCredentials: true,
  headers: { "Content-Type": "application/json", "X-Montra-App": "admin" },
});

export type FaultStatus = "DRAFT" | "REVIEWED";
export type FaultSource = "MANUFACTURER_MANUAL" | "VERIFIED_TECHNICIAN";
export type FaultBrandKind = "CONTROL" | "INVERTER";

export const SOURCE_AR: Record<FaultSource, string> = {
  MANUFACTURER_MANUAL: "دليل الشركة المصنعة",
  VERIFIED_TECHNICIAN: "فني موثّق راجعه",
};
export const KIND_AR: Record<FaultBrandKind, string> = { CONTROL: "كارت كنترول", INVERTER: "انفرتر" };
export const STATUS_AR: Record<FaultStatus, string> = { DRAFT: "مسودة", REVIEWED: "تمت المراجعة (منشور)" };

export interface FaultModel {
  id: string;
  brandId: string;
  slug: string;
  name: string;
  /** The card as technicians call it («كارت كاس»). */
  nameAr: string | null;
  version: string | null;
  _count?: { codes: number };
}
export interface FaultBrand {
  id: string;
  slug: string;
  name: string;
  nameAr: string | null;
  kind: FaultBrandKind;
  models: FaultModel[];
}
export interface FaultCode {
  id: string;
  modelId: string;
  code: string;
  codeSlug: string;
  meaningAr: string;
  meaningEn: string | null;
  causesAr: string[] | null;
  causesEn: string[] | null;
  checkStepsAr: string[] | null;
  checkStepsEn: string[] | null;
  relatedItemIds: string[] | null;
  relatedCategoryIds: string[] | null;
  /** Lit bars of the card's display («ABF»), or null. */
  segments: string | null;
  displayNoteAr: string | null;
  displayNoteEn: string | null;
  topic: string | null;
  guideSlugs: string[] | null;
  sourceType: FaultSource;
  sourceNote: string;
  sourceUrl: string | null;
  status: FaultStatus;
  reviewedAt: string | null;
  reviewedById: string | null;
  updatedAt: string;
  model: { id: string; slug: string; name: string; version: string | null; brand: { id: string; slug: string; name: string } };
  relatedItems?: Array<{ id: string; name: string; nameAr: string | null; slug: string | null }>;
  relatedCategories?: Array<{ id: string; name: string; nameAr: string | null; slug: string }>;
}
export interface FaultCodeInput {
  modelId: string;
  code: string;
  meaningAr: string;
  meaningEn?: string;
  causesAr?: string[];
  causesEn?: string[];
  checkStepsAr?: string[];
  checkStepsEn?: string[];
  relatedItemIds?: string[];
  relatedCategoryIds?: string[];
  segments?: string;
  displayNoteAr?: string;
  displayNoteEn?: string;
  topic?: string;
  guideSlugs?: string[];
  sourceType: FaultSource;
  sourceNote: string;
  sourceUrl?: string;
}
export interface ImportReport {
  dryRun: boolean;
  total: number;
  created: number;
  updated: number;
  skipped: number;
  errors: number;
  rows: Array<{
    row: number;
    brand: string;
    model: string;
    code: string;
    action: "CREATE" | "UPDATE" | "SKIP_REVIEWED" | "ERROR";
    problems: string[];
    newBrand?: boolean;
    newModel?: boolean;
  }>;
}

/** Arabic text for every problem code the backend can return. */
export const PROBLEM_AR: Record<string, string> = {
  CODE_REQUIRED: "الكود فاضي",
  CODE_TOO_LONG: "الكود أطول من 40 حرفًا",
  CODE_NO_SLUG: "الكود لازم يكون فيه حروف أو أرقام",
  MEANING_REQUIRED: "المعنى بالعربي فاضي",
  MEANING_TOO_LONG: "المعنى طويل جدًا",
  SOURCE_TYPE_INVALID: "نوع المصدر لازم MANUFACTURER_MANUAL أو VERIFIED_TECHNICIAN",
  SOURCE_NOTE_REQUIRED: "المصدر فاضي (اسم الدليل وصفحته، أو الفني اللي راجع)",
  SOURCE_NOTE_TOO_LONG: "وصف المصدر طويل",
  SOURCE_URL_INVALID: "رابط المصدر مش صحيح",
  BRAND_REQUIRED: "الماركة فاضية أو اسمها محجوز",
  MODEL_REQUIRED: "الطراز فاضي",
  BRAND_KIND_INVALID: "نوع الماركة لازم CONTROL أو INVERTER",
  DUPLICATE_IN_FILE: "نفس الكود متكرر في الملف",
  ITEM_NOT_FOUND: "منتج مرتبط مش موجود (راجع الـ slug)",
  CATEGORY_NOT_FOUND: "قسم مرتبط مش موجود (راجع الـ slug)",
  SEGMENTS_INVALID: "شكل الشاشة غير صحيح: استخدم الحروف من A إلى G فقط",
  TOPIC_INVALID: "نوع الكود غير معروف",
  GUIDE_NOT_FOUND: "دليل الصيانة غير موجود (راجع آخر جزء من رابطه)",
};

export function errorText(e: unknown, fallback: string): string {
  const d = (e as { response?: { data?: { message?: unknown; problems?: string[] } } })?.response?.data;
  if (d?.problems?.length) return d.problems.map((p) => PROBLEM_AR[p] ?? p).join("، ");
  const m = d?.message;
  if (typeof m === "string") return m;
  if (m && typeof m === "object" && Array.isArray((m as { problems?: string[] }).problems)) {
    return ((m as { problems: string[] }).problems).map((p) => PROBLEM_AR[p] ?? p).join("، ");
  }
  if (Array.isArray(m)) return m.join("، ");
  return fallback;
}

export const faultCodesApi = {
  brands: () => http.get<FaultBrand[]>("/admin/fault-codes/brands").then((r) => r.data),
  createBrand: (b: { name: string; nameAr?: string; kind?: FaultBrandKind; slug?: string }) => http.post("/admin/fault-codes/brands", b).then((r) => r.data),
  updateBrand: (id: string, b: { name?: string; nameAr?: string; kind?: FaultBrandKind; slug?: string }) => http.patch(`/admin/fault-codes/brands/${id}`, b).then((r) => r.data),
  deleteBrand: (id: string) => http.delete(`/admin/fault-codes/brands/${id}`).then((r) => r.data),
  options: () => http.get<{ topics: string[]; guides: Array<{ slug: string; titleAr: string }> }>("/admin/fault-codes/options").then((r) => r.data),
  createModel: (b: { brandId: string; name: string; nameAr?: string; version?: string }) => http.post("/admin/fault-codes/models", b).then((r) => r.data),
  updateModel: (id: string, b: { name?: string; nameAr?: string; version?: string }) => http.patch(`/admin/fault-codes/models/${id}`, b).then((r) => r.data),
  deleteModel: (id: string) => http.delete(`/admin/fault-codes/models/${id}`).then((r) => r.data),
  codes: (q: { status?: FaultStatus; brandId?: string; modelId?: string; q?: string; page?: number; limit?: number }) =>
    http
      .get<{ total: number; page: number; limit: number; drafts: number; data: FaultCode[] }>("/admin/fault-codes/codes", { params: q })
      .then((r) => r.data),
  code: (id: string) => http.get<FaultCode>(`/admin/fault-codes/codes/${id}`).then((r) => r.data),
  createCode: (b: FaultCodeInput) => http.post<FaultCode>("/admin/fault-codes/codes", b).then((r) => r.data),
  updateCode: (id: string, b: Partial<FaultCodeInput>) => http.patch<FaultCode & { reviewReset?: boolean }>(`/admin/fault-codes/codes/${id}`, b).then((r) => r.data),
  deleteCode: (id: string) => http.delete(`/admin/fault-codes/codes/${id}`).then((r) => r.data),
  review: (id: string) => http.post(`/admin/fault-codes/codes/${id}/review`).then((r) => r.data),
  unpublish: (id: string) => http.post(`/admin/fault-codes/codes/${id}/unpublish`).then((r) => r.data),
  template: () => http.get<Blob>("/admin/fault-codes/import/template", { responseType: "blob" }).then((r) => r.data),
  importFile: (file: File, dryRun: boolean) => {
    const fd = new FormData();
    fd.append("file", file);
    return http
      .post<ImportReport>("/admin/fault-codes/import", fd, { params: { dryRun: String(dryRun) }, headers: { "Content-Type": "multipart/form-data" } })
      .then((r) => r.data);
  },
};

/** Text area value ⇄ list: one item per line. */
export const linesToText = (v: string[] | null | undefined) => (v ?? []).join("\n");
export const textToLines = (s: string) =>
  s
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 12);
