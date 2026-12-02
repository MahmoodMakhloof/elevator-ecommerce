/**
 * Category picks for the open market. The backend treats a selected parent as
 * covering all its children (open-market matching), so selecting a parent
 * drops its children from the set and children show as "covered".
 */

import type { traderApi } from '@montra/core';

export function toggleCategory(selected: Set<string>, tree: traderApi.CatalogCategory[], id: string): Set<string> {
  const next = new Set(selected);
  if (next.has(id)) {
    next.delete(id);
    return next;
  }
  next.add(id);
  const parent = tree.find((p) => p.id === id);
  // Parent chosen: its children are implied, keep the payload minimal.
  parent?.children?.forEach((c) => next.delete(c.id));
  return next;
}

/** How many leaf-or-parent picks are effective (for the summary line). */
export function selectedCount(selected: Set<string>): number {
  return selected.size;
}

/** True if the child is selected itself or through its parent. */
export function isCovered(selected: Set<string>, parentId: string, childId: string): boolean {
  return selected.has(parentId) || selected.has(childId);
}

export function sameSet(a: Set<string>, b: Set<string>): boolean {
  if (a.size !== b.size) return false;
  for (const v of a) if (!b.has(v)) return false;
  return true;
}
