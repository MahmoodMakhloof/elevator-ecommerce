import type { BadgeProps } from "@/components/ui/badge";
import type { Project } from "@/lib/types";

/**
 * Presentation helpers shared by the projects list, the project page and the
 * printed project sheet, so the three never disagree on a reference number,
 * a status colour or where a project sits in its lifecycle.
 */
type Locale = "ar" | "en";

const pick = (locale: Locale, ar: string, en: string) => (locale === "ar" ? ar : en);

/** Short human reference, e.g. "PRJ-3F9A1C2B". The barcode carries the full id. */
export function projectRef(id: string | undefined | null): string {
  if (!id) return "PRJ-—";
  return `PRJ-${id.replace(/-/g, "").slice(0, 8).toUpperCase()}`;
}

export const projectStatusVariant: Record<Project["status"], BadgeProps["variant"]> = {
  DRAFT: "secondary",
  PENDING_QUOTES: "warning",
  QUOTED: "info",
  ORDERED: "success",
  CANCELLED: "destructive",
};

export const projectStatusKey = {
  DRAFT: "draft",
  PENDING_QUOTES: "pending",
  QUOTED: "quoted",
  ORDERED: "ordered",
  CANCELLED: "cancelled",
} as const satisfies Record<Project["status"], string>;

/** Hex tones for the printed sheet, where theme tokens do not exist. */
export const projectStatusPrintTone: Record<Project["status"], { fg: string; bg: string }> = {
  DRAFT: { fg: "#475569", bg: "#f1f5f9" },
  PENDING_QUOTES: { fg: "#b45309", bg: "#fef3c7" },
  QUOTED: { fg: "#0a5fc2", bg: "#e0efff" },
  ORDERED: { fg: "#047857", bg: "#d1fae5" },
  CANCELLED: { fg: "#b91c1c", bg: "#fee2e2" },
};

/**
 * The milestones of a project in the free BOM tool. Returns the index of the
 * last one reached (0-based), or -1 for a cancelled project. A project awarded
 * through the removed Montra-managed flow (ORDERED, docs/ARCHIVE.md) counts as
 * confirmed.
 */
export function lifecycleStep(project: Pick<Project, "status" | "bomConfirmedAt">): number {
  if (project.status === "CANCELLED") return -1;
  return project.bomConfirmedAt || project.status === "ORDERED" ? 1 : 0;
}

export function lifecycleLabels(locale: Locale): string[] {
  return [
    pick(locale, "إنشاء المشروع", "Project created"),
    pick(locale, "اعتماد قائمة المواد", "BOM confirmed"),
  ];
}

export function formatDate(
  value: string | Date | null | undefined,
  locale: Locale,
  withTime = false,
): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", {
    year: "numeric",
    month: "short",
    day: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
}

export function unitLabel(unit: string | undefined, locale: Locale): string {
  const u = String(unit || "PCS").toUpperCase();
  if (locale !== "ar") return u === "PCS" ? "pcs" : u.toLowerCase();
  return ({ PCS: "قطعة", SET: "طقم", M: "متر", KG: "كجم" } as Record<string, string>)[u] || u;
}

const BOM_CATEGORY: Record<string, [string, string]> = {
  DOOR: ["أبواب", "Doors"],
  MACHINE: ["ماكينات", "Machines"],
  CONTROLLER: ["لوحات تحكم", "Controllers"],
  RAIL: ["سكك", "Rails"],
  CABLE: ["كابلات", "Cables"],
  ACCESSORY: ["ملحقات", "Accessories"],
  SAFETY: ["أمان", "Safety"],
  ELECTRICAL: ["كهرباء", "Electrical"],
  CABIN_FIXTURES: ["تجهيزات الكابينة", "Cabin fixtures"],
};

/** BOM line category enum → label, for lines with no matched catalog item. */
export function bomCategoryLabel(category: string | undefined, locale: Locale): string {
  const pair = category ? BOM_CATEGORY[category.toUpperCase()] : undefined;
  if (!pair) return category || "—";
  return locale === "ar" ? pair[0] : pair[1];
}

/** Copy used only by the projects screens and the printed sheet. */
export function projectCopy(locale: Locale) {
  return {
    reference: pick(locale, "رقم المرجع", "Reference"),
    searchPlaceholder: pick(locale, "ابحث باسم المشروع أو رقم المرجع…", "Search by project name or reference…"),
    all: pick(locale, "الكل", "All"),
    noMatches: pick(locale, "لا توجد مشاريع مطابقة", "No matching projects"),
    noMatchesHint: pick(locale, "جرّب كلمة بحث أخرى أو غيّر الفلتر.", "Try another search term or change the filter."),
    bomLines: pick(locale, "بند في القائمة", "BOM lines"),
    totalElevators: pick(locale, "إجمالي المصاعد", "Total elevators"),
    subtitle: pick(
      locale,
      "حدّد مواصفات المصعد واحصل على قائمة المواد مجانًا، ثم صدّرها أو اطلب عليها عروض أسعار أو حوّلها إلى مناقصة.",
      "Specify the elevator and get a free bill of materials, then export it, ask traders for quotes or turn it into a tender.",
    ),
    supportTitle: pick(locale, "تحتاج مساعدة في مشروعك؟", "Need help with your project?"),
    supportBody: pick(
      locale,
      "فريق مونترا يساعدك في مراجعة قائمة المواد والمواصفات.",
      "The Montra team can help you review your BOM and specifications.",
    ),
    back: pick(locale, "مشاريعي", "My projects"),
    progress: pick(locale, "مراحل المشروع", "Project progress"),
    cancelled: pick(locale, "تم إلغاء هذا المشروع", "This project was cancelled"),
    overview: pick(locale, "نظرة عامة", "Overview"),
    specs: pick(locale, "المواصفات الفنية", "Technical specifications"),
    elevator: pick(locale, "مصعد", "Elevator"),
    cabin: pick(locale, "الكابينة", "Cabin"),
    doorOrigin: pick(locale, "منشأ الأبواب", "Door origin"),
    machineOrigin: pick(locale, "منشأ الماكينة", "Machine origin"),
    features: pick(locale, "إضافات", "Features"),
    notes: pick(locale, "ملاحظات", "Notes"),
    lastUpdate: pick(locale, "آخر تحديث", "Last update"),
    created: pick(locale, "تاريخ الإنشاء", "Created"),
    printSheet: pick(locale, "طباعة ملف المشروع", "Print project sheet"),
    // printed sheet
    docTitle: pick(locale, "ملف مشروع مصاعد", "Elevator Project Sheet"),
    issued: pick(locale, "تاريخ الإصدار", "Issued"),
    client: pick(locale, "بيانات العميل", "Client"),
    name: pick(locale, "الاسم", "Name"),
    phone: pick(locale, "الهاتف", "Phone"),
    email: pick(locale, "البريد الإلكتروني", "Email"),
    projectInfo: pick(locale, "بيانات المشروع", "Project information"),
    projectName: pick(locale, "اسم المشروع", "Project name"),
    status: pick(locale, "الحالة", "Status"),
    bomStatus: pick(locale, "حالة قائمة المواد", "BOM status"),
    bomConfirmedOn: pick(locale, "معتمدة في", "Confirmed on"),
    bomPending: pick(locale, "لم تُعتمد بعد", "Not confirmed yet"),
    description: pick(locale, "الوصف", "Description"),
    image: pick(locale, "الصورة", "Image"),
    totalQty: pick(locale, "إجمالي الكميات", "Total quantity"),
    subtotal: pick(locale, "الإجمالي", "Total"),
    signClient: pick(locale, "توقيع العميل", "Client signature"),
    signMontra: pick(locale, "اعتماد مونترا", "Montra approval"),
    date: pick(locale, "التاريخ", "Date"),
    disclaimer: pick(
      locale,
      "هذا المستند صادر إلكترونيًا من منصة مونترا. قائمة المواد استرشادية، والأسعار يحددها المورّد الذي تتعامل معه.",
      "This document was generated electronically by the Montra platform. The bill of materials is indicative; prices are set by the supplier you deal with.",
    ),
    tagline: pick(locale, "منصة مونترا لقطع ومشاريع المصاعد", "Montra — elevator parts & projects platform"),
    page: pick(locale, "صفحة", "Page"),
  };
}
