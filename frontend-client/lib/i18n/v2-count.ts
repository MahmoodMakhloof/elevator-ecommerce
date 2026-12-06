/**
 * Arabic count phrase (MSA): 1 and 2 have their own words (واحد / المثنى),
 * 3–10 take the plural, 11–99 the singular accusative (تمييز منصوب), and
 * 100, 101, 102… the singular. `forms` = [one, two, few (جمع), many (مفرد منصوب), other (مفرد)].
 */
export function arCount(n: number, forms: [one: string, two: string, few: string, many: string, other: string]): string {
  const [one, two, few, many, other] = forms;
  if (n === 1) return one;
  if (n === 2) return two;
  const m = n % 100;
  if (m >= 3 && m <= 10) return `${n} ${few}`;
  if (m >= 11 && m <= 99) return `${n} ${many}`;
  return `${n} ${other}`;
}
