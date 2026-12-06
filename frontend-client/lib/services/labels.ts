import { Building2, Wrench, CalendarCheck, Sparkles, type LucideIcon } from "lucide-react";
import type { SiteConfig } from "@/lib/site-config";
import type { ServiceRequestStatus, ServiceType } from "./types";

export const SERVICE_TYPE_META: Record<ServiceType, {
  ar: string; en: string; shortAr: string; descAr: string; descEn: string;
  feeKey: keyof SiteConfig["services"]; icon: LucideIcon;
}> = {
  NEW_INSTALLATION: {
    ar: "تركيب أسانسير جديد", en: "New elevator installation", shortAr: "تركيب جديد",
    descAr: "من المعاينة والتصميم حتى التسليم والتشغيل — لمبنى جديد أو بئر جاهز.",
    descEn: "From survey and design to handover — for a new building or a ready shaft.",
    feeKey: "feeNewInstallation", icon: Building2,
  },
  REPAIR: {
    ar: "إصلاح عطل", en: "Breakdown repair", shortAr: "إصلاح عطل",
    descAr: "المصعد متوقف أو يصدر صوتًا أو اهتزازًا؟ يعاينه مهندس ويحدد العطل وتكلفة الإصلاح.",
    descEn: "Stopped, noisy or shaking? An engineer diagnoses the fault and prices the fix.",
    feeKey: "feeRepair", icon: Wrench,
  },
  MAINTENANCE_CONTRACT: {
    ar: "عقد صيانة دورية", en: "Maintenance contract", shortAr: "صيانة دورية",
    descAr: "زيارات شهرية منتظمة تحافظ على الأمان وتقلل الأعطال المفاجئة.",
    descEn: "Regular monthly visits that keep it safe and cut sudden breakdowns.",
    feeKey: "feeMaintenanceContract", icon: CalendarCheck,
  },
  MODERNIZATION: {
    ar: "تحديث وتجديد", en: "Modernization", shortAr: "تحديث",
    descAr: "تغيير لوحة التحكم أو الكابينة أو الأبواب لمصعد قديم بدلًا من استبداله بالكامل.",
    descEn: "Replace the controller, cabin or doors of an older lift instead of the whole unit.",
    feeKey: "feeModernization", icon: Sparkles,
  },
};

export const STATUS_META: Record<ServiceRequestStatus, { ar: string; en: string; tone: "neutral" | "warning" | "info" | "success" | "danger" }> = {
  PENDING_PAYMENT: { ar: "في انتظار دفع المعاينة", en: "Awaiting inspection payment", tone: "warning" },
  RECEIPT_SUBMITTED: { ar: "جاري مراجعة الإيصال", en: "Receipt under review", tone: "info" },
  PAID: { ar: "تم الدفع — جاري تحديد الميعاد", en: "Paid — scheduling", tone: "info" },
  SCHEDULED: { ar: "تم تحديد ميعاد المعاينة", en: "Visit scheduled", tone: "info" },
  INSPECTED: { ar: "تمت المعاينة — جاري تجهيز العرض", en: "Inspected — preparing quote", tone: "info" },
  QUOTED: { ar: "عرض السعر جاهز", en: "Quote ready", tone: "warning" },
  ACCEPTED: { ar: "في انتظار العربون", en: "Awaiting deposit", tone: "warning" },
  DECLINED: { ar: "تم رفض العرض", en: "Quote declined", tone: "neutral" },
  IN_PROGRESS: { ar: "جاري التنفيذ", en: "In progress", tone: "info" },
  COMPLETED: { ar: "تم التنفيذ", en: "Completed", tone: "success" },
  CANCELLED: { ar: "ملغي", en: "Cancelled", tone: "danger" },
};

const AFTER = (...s: ServiceRequestStatus[]) => s;
export const JOURNEY = [
  { key: "book", ar: "الحجز", en: "Booked", reachedAt: AFTER("PENDING_PAYMENT", "RECEIPT_SUBMITTED", "PAID", "SCHEDULED", "INSPECTED", "QUOTED", "ACCEPTED", "IN_PROGRESS", "COMPLETED", "DECLINED") },
  { key: "pay", ar: "دفع المعاينة", en: "Inspection paid", reachedAt: AFTER("PAID", "SCHEDULED", "INSPECTED", "QUOTED", "ACCEPTED", "IN_PROGRESS", "COMPLETED", "DECLINED") },
  { key: "visit", ar: "المعاينة", en: "Inspection", reachedAt: AFTER("INSPECTED", "QUOTED", "ACCEPTED", "IN_PROGRESS", "COMPLETED", "DECLINED") },
  { key: "quote", ar: "عرض السعر", en: "Quote", reachedAt: AFTER("QUOTED", "ACCEPTED", "IN_PROGRESS", "COMPLETED", "DECLINED") },
  { key: "work", ar: "التنفيذ", en: "Work", reachedAt: AFTER("IN_PROGRESS", "COMPLETED") },
  { key: "done", ar: "التسليم", en: "Handover", reachedAt: AFTER("COMPLETED") },
];

/**
 * Lowest inspection fee for `type` across the governorates Montra actually
 * covers ("starting from X") — null when the type has no coverage yet, in
 * which case callers show "السعر حسب المحافظة" instead of a number. Replaces
 * the old single settings-default fee: since coverage 2026-09-22, the exact
 * fee depends on the customer's governorate and is only known once they pick
 * one in the booking wizard.
 */
export function serviceMinFee(config: SiteConfig, type: ServiceType): number | null {
  const v = config.services?.minFees?.[type];
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

/**
 * Service-request dates (visit schedule, quote validity, receipt review) are
 * always Egypt wall-clock time, regardless of the visitor's device timezone —
 * unlike `formatDate` in `lib/utils.ts`, which uses the browser's local zone.
 */
export function formatCairoDate(
  input: string | Date,
  locale: "ar" | "en",
  options?: Intl.DateTimeFormatOptions,
): string {
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Cairo",
    ...options,
  }).format(new Date(input));
}
