/** Oldest due date first; items without a (valid) due date last — never NaN in a sort comparator. */
export function byDueDate(a: { dueDate?: string | null }, b: { dueDate?: string | null }): number {
  const ta = a.dueDate ? Date.parse(a.dueDate) : NaN;
  const tb = b.dueDate ? Date.parse(b.dueDate) : NaN;
  const fa = Number.isFinite(ta);
  const fb = Number.isFinite(tb);
  if (fa && fb) return ta - tb;
  return fa ? -1 : fb ? 1 : 0;
}
