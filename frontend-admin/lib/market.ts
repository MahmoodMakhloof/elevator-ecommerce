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

export function flag(code: string | null | undefined): string {
  if (!code || !/^[A-Za-z]{2}$/.test(code)) return "";
  return String.fromCodePoint(...code.toUpperCase().split("").map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}

export function money(amount: number | string | null | undefined, currency: string, decimals = 2): string {
  const n = typeof amount === "string" ? Number(amount) : amount ?? 0;
  try {
    return new Intl.NumberFormat("ar-EG", { style: "currency", currency, minimumFractionDigits: 0, maximumFractionDigits: decimals }).format(
      Number.isFinite(n) ? (n as number) : 0,
    );
  } catch {
    return `${n} ${currency}`;
  }
}

export function place(r: { city?: string | null; region?: { nameAr: string } | null; country?: { nameAr: string } | null }): string {
  return [r.city, r.region?.nameAr, r.country?.nameAr].filter(Boolean).join("، ");
}
