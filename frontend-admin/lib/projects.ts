/**
 * Project labels shared by the project pages (list, risk signals; the detail
 * page adopts them when it is migrated). Render with
 *   <StatusBadge status={s} label={projectStatusLabel(s)} />
 * so a project status reads the same everywhere. PENDING_QUOTES / QUOTED belong
 * to the removed Montra-managed awarding (docs/ARCHIVE.md); ORDERED marks a
 * project awarded back then (read-only).
 */
/** Re-exported for the project pages; the helper lives with the other formatters. */
export { formatPercent } from "@/lib/format/format";

/** Project lifecycle wording used on the project pages since launch. */
export const PROJECT_STATUS_LABELS: Record<string, string> = {
  DRAFT: "مسودة",
  ORDERED: "مُرسّى سابقًا",
  CANCELLED: "ملغي",
};

export function projectStatusLabel(status: string | null | undefined): string | undefined {
  return status ? PROJECT_STATUS_LABELS[status] : undefined;
}
