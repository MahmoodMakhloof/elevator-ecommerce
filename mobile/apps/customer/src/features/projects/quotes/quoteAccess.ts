/**
 * How the quote detail screen opens a request, from its route params:
 * the private token (right after submitting, also works for guests),
 * reference + mobile (tracking), or the id (signed-in owner).
 */
import type { projectsApi } from '@montra/core';
import { toEgyptianLocal } from './phone';

export interface QuoteRouteParams {
  id?: string;
  token?: string;
  ref?: string;
  phone?: string;
}

/** The [id] segment is "track" when opened by reference + phone, "new" right after submit. */
export function accessFromParams(p: QuoteRouteParams): projectsApi.QuoteAccess | null {
  if (p.token) return { token: p.token };
  if (p.ref && p.phone) return { reference: p.ref.trim().toUpperCase(), phone: toEgyptianLocal(p.phone) };
  if (p.id && p.id !== 'track' && p.id !== 'new') return { id: p.id };
  return null;
}
