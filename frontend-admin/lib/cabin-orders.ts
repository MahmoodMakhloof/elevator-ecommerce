/**
 * Cabin-order labels and tones shared by every cabin page (list, deposits
 * queue, manufacturer detail; the order detail page adopts them when it is
 * migrated). Render with
 *   <StatusBadge status={s} label={cabinDepositLabel(s)} tone={CABIN_DEPOSIT_TONES[s]} />
 * so the same status reads the same everywhere.
 */
import type { Tone } from "@/lib/status/status-tones";

/** Deposit (escrow) states of a cabin order. */
export const CABIN_DEPOSIT_LABELS: Record<string, string> = {
  PENDING: "بانتظار التحويل",
  RECEIPT_SUBMITTED: "إيصال بانتظار المراجعة",
  CONFIRMED: "محفوظ لدى المنصة",
  SETTLED: "تمت التسوية للمصنع",
  REFUNDED: "تم رد العربون",
  FORFEITED: "تم تحويله للمصنع",
  WAIVED: "تم الإعفاء",
  NOT_REQUIRED: "لا يوجد عربون",
};

/**
 * Local tone overrides: a confirmed deposit is money held in escrow until the
 * order is delivered or cancelled, so it reads as in progress, not done.
 */
export const CABIN_DEPOSIT_TONES: Partial<Record<string, Tone>> = { CONFIRMED: "info" };

/**
 * Order-status tones for the held-deposit queue: only delivery is coloured,
 * because that is when the deposit settles to the factory. Cancelled stays
 * neutral like everywhere else (refund or forfeit is shown on the deposit);
 * every other state is still running.
 */
export const ESCROW_ORDER_TONES: Record<string, Tone> = { DELIVERED: "success", CANCELLED: "neutral" };

export function cabinDepositLabel(status: string | null | undefined): string | undefined {
  return status ? CABIN_DEPOSIT_LABELS[status] : undefined;
}

/** True while the admin can still confirm or waive the deposit. */
export function isDepositActionable(status: string | null | undefined): boolean {
  return status === "PENDING" || status === "RECEIPT_SUBMITTED";
}

/** Where an order is in the manufacturer-offer chain. */
export const CABIN_ASSIGNMENT_LABELS: Record<string, string> = {
  NOT_STARTED: "لم يُعرض على المصانع بعد",
  OFFERING: "معروض على مصنع",
  ASSIGNED: "مسند لمصنع",
  ESCALATED: "كل المصانع رفضت",
};

export const CABIN_ASSIGNMENT_TONES: Record<string, Tone> = {
  NOT_STARTED: "neutral",
  OFFERING: "info",
  ASSIGNED: "success",
  ESCALATED: "danger",
};

/**
 * "W×D×H" (mm, Arabic digits) from the frozen design snapshot, or null when it
 * has no dimensions. Render inside <bdi dir="ltr"> so the order stays W×D×H.
 */
export function cabinDimensions(configSnapshot: unknown): string | null {
  const d = (configSnapshot as { dimensions?: { widthMm?: number; depthMm?: number; heightMm?: number } } | null)
    ?.dimensions;
  if (!d) return null;
  // Arabic digits without thousands grouping: these are measurements, not amounts.
  const n = (v?: number) => (v == null ? "—" : String(v).replace(/\d/g, (c) => "٠١٢٣٤٥٦٧٨٩"[Number(c)]));
  return `${n(d.widthMm)}×${n(d.depthMm)}×${n(d.heightMm)}`;
}
