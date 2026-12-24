import { entryKeyOf, type NavGroupKey, type NavItem } from "./nav-config";

/** Rows waiting per page path (queues that share a page are added up). */
export function waitingByPath(rows: ReadonlyArray<{ href: string; count: number }>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of rows) {
    if (r.count <= 0) continue;
    const path = r.href.split("?")[0];
    out[path] = (out[path] ?? 0) + r.count;
  }
  return out;
}

/** The same counts per menu entry (its tabs included) and per group, so a folded group still says what waits inside. */
export function waitingInMenu(waiting: Record<string, number>, items: NavItem[]) {
  const byEntry: Record<string, number> = {};
  const byGroup: Partial<Record<NavGroupKey, number>> = {};
  for (const item of items) {
    const n = item.kind === "page" && item.placement !== "palette" ? waiting[item.href] ?? 0 : 0;
    if (!n) continue;
    const entry = entryKeyOf(item);
    byEntry[entry] = (byEntry[entry] ?? 0) + n;
    byGroup[item.group] = (byGroup[item.group] ?? 0) + n;
  }
  return { byEntry, byGroup };
}
