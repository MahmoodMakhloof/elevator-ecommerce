/** Labels and helpers for the open market and verification screens (admin is Arabic-only). */

export const PART_REQUEST_STATUS: Record<string, string> = {
  OPEN: "يستقبل عروض",
  CLOSED: "مغلق",
  EXPIRED: "انتهى",
  CANCELLED: "ملغي",
};

export const VERIFICATION_STATUS: Record<string, string> = {
  PENDING: "قيد المراجعة",
  APPROVED: "موثّق",
  REJECTED: "مرفوض",
};

export const PRO_TYPE: Record<string, string> = {
  TECHNICIAN: "فني",
  COMPANY: "شركة",
};

export const DOC_KIND: Record<string, string> = {
  NATIONAL_ID: "البطاقة / الهوية",
  PROFESSION_PROOF: "إثبات المهنة",
  COMMERCIAL_REGISTER: "السجل التجاري",
  TAX_CARD: "البطاقة الضريبية",
  OTHER: "مستند آخر",
};

/**
 * Country as its ISO code ("EG"). docs/DESIGN_PREMIUM.md rule 8: no emoji, so
 * no flag glyphs; where a country name is shown next to it, drop this.
 */
export function flag(code: string | null | undefined): string {
  if (!code || !/^[A-Za-z]{2}$/.test(code)) return "";
  return code.toUpperCase();
}

export function money(amount: number | string | null | undefined, currency: string, decimals = 2): string {
  const n = typeof amount === "string" ? Number(amount) : amount ?? 0;
  try {
    return new Intl.NumberFormat("ar-EG-u-nu-latn", { style: "currency", currency, minimumFractionDigits: 0, maximumFractionDigits: decimals }).format(
      Number.isFinite(n) ? (n as number) : 0,
    );
  } catch {
    return `${n} ${currency}`;
  }
}

export function place(r: { city?: string | null; region?: { nameAr: string } | null; country?: { nameAr: string } | null }): string {
  return [r.city, r.region?.nameAr, r.country?.nameAr].filter(Boolean).join("، ");
}

// ── Admin operations: moderation, reports, KPIs ──────────────────────────────

export const REPORT_REASON: Record<string, string> = {
  SPAM: "إزعاج أو محتوى غير متعلق",
  MISLEADING: "معلومات مضللة",
  ABUSIVE: "إساءة",
  FRAUD: "احتيال",
  NO_RESPONSE: "لا يرد أو لم يلتزم",
  PROHIBITED: "محتوى ممنوع",
  OTHER: "سبب آخر",
  ALREADY_SOLD: "بِيع بالفعل",
};

export const REPORT_TARGET: Record<string, string> = {
  OFFER: "عرض سعر",
  TRADER: "تاجر",
  REQUEST: "طلب قطعة",
  CUSTOMER: "عميل",
};

export const REPORT_STATUS: Record<string, string> = {
  OPEN: "مفتوح",
  RESOLVED: "تمت المعالجة",
  DISMISSED: "مرفوض",
};

export const REPORT_ACTION: Record<string, string> = {
  NONE: "بدون إجراء",
  HIDE_CONTENT: "إخفاء المحتوى",
  MUTE_TRADER: "إيقاف التاجر",
  HIDE_REVIEW: "إخفاء التقييم",
};

/** 0 = Sunday … 6 = Saturday. */
export const WEEKDAYS: string[] = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

/** Backend warnings after saving a trader. */
export const TRADER_WARNING: Record<string, string> = {
  COUNTRY_DISABLED: "الدولة غير مفعّلة بعد في مونترا: لن تصل التاجر طلبات منها حتى تفعيلها.",
  NO_CATEGORIES: "لم تُحدَّد أقسام: لن تصل التاجر أي طلبات حتى يختار أقسامه.",
  FOUNDING_LIMIT: "وصلت دولة التاجر للحد الأقصى من الشركاء المؤسسين: أُنشئ التاجر بدون شارة المؤسس.",
};

/** "12.5%" or "—" when there is no base to compute it on. */
export function percentText(v: number | null | undefined): string {
  return v === null || v === undefined ? "—" : `${v.toLocaleString("ar-EG-u-nu-latn", { maximumFractionDigits: 1 })}%`;
}

/** Minutes → "45 دقيقة" / "3.5 ساعة" / "2 يوم"; "—" when unknown. */
export function durationText(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined) return "—";
  const fmt = (n: number) => n.toLocaleString("ar-EG-u-nu-latn", { maximumFractionDigits: 1 });
  if (minutes < 60) return `${fmt(minutes)} دقيقة`;
  if (minutes < 48 * 60) return `${fmt(minutes / 60)} ساعة`;
  return `${fmt(minutes / 1440)} يوم`;
}

/** YYYY-MM-DD of a date, days before today (UTC), for the KPI range inputs. */
export function isoDay(daysAgo = 0, now = new Date()): string {
  return new Date(now.getTime() - daysAgo * 86_400_000).toISOString().slice(0, 10);
}

/** A trader is muted when a mute is set and has no end date or ends in the future. */
export function isMutedNow(t: { marketMutedAt?: string | null; marketMutedUntil?: string | null } | null | undefined, now = new Date()): boolean {
  if (!t?.marketMutedAt) return false;
  return !t.marketMutedUntil || new Date(t.marketMutedUntil) > now;
}

/** Toggles a value in a list (chips / checkbox pickers). */
export function toggleIn<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}
