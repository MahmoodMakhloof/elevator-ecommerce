/**
 * The «other» service category (slug `other`, seeded by 20261208100000): the job
 * must say which service in free text (`otherService`, 2–120 characters); other
 * categories ignore it. Pure.
 */
export const OTHER_CATEGORY_SLUG = 'other';

export function otherServiceProblem(slug: string | null | undefined, otherService: string | null | undefined): 'OTHER_SERVICE_REQUIRED' | null {
  if (slug !== OTHER_CATEGORY_SLUG) return null;
  const v = (otherService ?? '').trim();
  return v.length >= 2 ? null : 'OTHER_SERVICE_REQUIRED';
}
