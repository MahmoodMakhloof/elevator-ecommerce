/** "27 محافظة" / "محافظتين" / "5 محافظات" — Arabic counted-noun agreement. */
export function formatGovernoratesAr(n: number): string {
  if (n === 1) return "محافظة واحدة";
  if (n === 2) return "محافظتين";
  if (n <= 10) return `${n} محافظات`;
  return `${n} محافظة`;
}

/** "3 أيام عمل" / "يومين عمل" / "15 يوم عمل" — Arabic counted-noun agreement. */
export function formatDaysAr(n: number): string {
  if (n === 1) return "يوم عمل واحد";
  if (n === 2) return "يومين عمل";
  if (n <= 10) return `${n} أيام عمل`;
  return `${n} يوم عمل`;
}
