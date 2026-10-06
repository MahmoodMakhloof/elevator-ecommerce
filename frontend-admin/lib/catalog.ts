/**
 * Catalog labels and tones shared by the stock page (and any page that shows a
 * stock level). Render with
 *   <StatusBadge status={s} label={STOCK_STATUS_LABELS[s]} tone={STOCK_STATUS_TONES[s]} />
 * EMPTY / LOW / OK are stock levels, not workflow states, so they are not in
 * the global STATUS_TONES map.
 */
import type { Tone } from "@/lib/status/status-tones";

export type StockStatus = "EMPTY" | "LOW" | "OK";

export const STOCK_STATUS_LABELS: Record<StockStatus, string> = {
  EMPTY: "نفد المخزون",
  LOW: "مخزون منخفض",
  OK: "متوفر",
};

export const STOCK_STATUS_TONES: Record<StockStatus, Tone> = {
  EMPTY: "danger",
  LOW: "warning",
  OK: "success",
};
