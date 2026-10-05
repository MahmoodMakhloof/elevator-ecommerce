/**
 * Project labels shared by the project pages (list, risk signals; the detail
 * page adopts them when it is migrated). Render with
 *   <StatusBadge status={s} label={projectStatusLabel(s)} />
 * so a project status reads the same everywhere. Tones come from the global
 * STATUS_TONES map (PENDING_QUOTES warning, QUOTED info, ORDERED success,
 * DRAFT / CANCELLED neutral); no local tone override is needed.
 */
import { ADMIN_LOCALE } from "@/lib/i18n";

/** Project lifecycle wording used on the project pages since launch. */
export const PROJECT_STATUS_LABELS: Record<string, string> = {
  DRAFT: "مسودة",
  PENDING_QUOTES: "في انتظار العروض",
  QUOTED: "تم تقديم العروض",
  ORDERED: "تم الطلب",
  CANCELLED: "ملغي",
};

export function projectStatusLabel(status: string | null | undefined): string | undefined {
  return status ? PROJECT_STATUS_LABELS[status] : undefined;
}

/** Percent points ("١٢٫٥٪"), up to two decimals, Arabic digits. */
export function formatPercent(points: number | null | undefined, maxDecimals = 2): string {
  const n = Number(points ?? 0);
  return `${new Intl.NumberFormat(ADMIN_LOCALE, { maximumFractionDigits: maxDecimals }).format(Number.isFinite(n) ? n : 0)}٪`;
}
