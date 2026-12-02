/**
 * Quote requests only accept Egyptian mobiles in local form (01xxxxxxxxx).
 * Accounts store E.164 (+2010…), so we convert for prefill and accept either
 * form (and Arabic-Indic digits) when the user types.
 */
import { normalizeDigits, projectsApi } from '@montra/core';

export function toEgyptianLocal(input: string | null | undefined): string {
  if (!input) return '';
  let d = normalizeDigits(input).replace(/[^\d+]/g, '');
  if (d.startsWith('+20')) d = `0${d.slice(3)}`;
  else if (d.startsWith('0020')) d = `0${d.slice(4)}`;
  else if (d.startsWith('20') && d.length === 12) d = `0${d.slice(2)}`;
  return d.replace(/\D/g, '');
}

export function isEgyptianMobile(input: string): boolean {
  return projectsApi.EGYPTIAN_MOBILE.test(toEgyptianLocal(input));
}
