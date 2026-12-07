/**
 * What a person says they are when they sign up (User.declaredRole). Unverified
 * and informational: it tunes onboarding and analytics; verification
 * (User.proType) is what grants PRO prices or provider tools.
 */
export const DECLARED_ROLES = ['TECHNICIAN', 'COMPANY', 'OWNER'] as const;
export type DeclaredRole = (typeof DECLARED_ROLES)[number];

export function isDeclaredRole(v: unknown): v is DeclaredRole {
  return typeof v === 'string' && (DECLARED_ROLES as readonly string[]).includes(v);
}
