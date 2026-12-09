import { createHash } from 'crypto';

/**
 * Meta Conversions API, server side of the «Lead» event (growth item 5).
 * Pure builders: hashing, normalisation and the payload. Sending lives in
 * meta-capi.service.ts. The browser Pixel sends the same event with the same
 * `event_id`, so Meta counts one lead, not two.
 */

export interface LeadInput {
  /** Shared with the browser Pixel's `eventID` (dedup). */
  eventId: string;
  eventTimeSec: number;
  sourceUrl?: string;
  /** E.164 (with or without "+"). */
  phone?: string | null;
  email?: string | null;
  fbp?: string | null;
  fbc?: string | null;
  clientIp?: string | null;
  userAgent?: string | null;
  countryCode?: string | null;
}

export const sha256 = (s: string): string => createHash('sha256').update(s, 'utf8').digest('hex');

/** Meta wants digits only (country code included, no "+"), lowercase/trimmed e-mail. */
export function hashPhone(phone: string | null | undefined): string | null {
  const digits = (phone ?? '').replace(/\D/g, '');
  return digits.length >= 7 ? sha256(digits) : null;
}
export function hashEmail(email: string | null | undefined): string | null {
  const v = (email ?? '').trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+$/.test(v) ? sha256(v) : null;
}
export function hashCountry(code: string | null | undefined): string | null {
  const v = (code ?? '').trim().toLowerCase();
  return /^[a-z]{2}$/.test(v) ? sha256(v) : null;
}

/** Only a sane event id is forwarded (it is chosen by the browser). */
export function cleanEventId(v: unknown): string | null {
  return typeof v === 'string' && /^[A-Za-z0-9_.:-]{8,64}$/.test(v) ? v : null;
}
/** Meta's fbp/fbc cookie values: forwarded as is when they look right. */
export function cleanFbCookie(v: unknown): string | null {
  return typeof v === 'string' && /^fb\.[0-9]\.[0-9]{10,13}\.[A-Za-z0-9_-]{4,200}$/.test(v) ? v : null;
}

export function buildLeadPayload(input: LeadInput, testEventCode?: string | null) {
  const userData: Record<string, unknown> = {};
  const ph = hashPhone(input.phone);
  const em = hashEmail(input.email);
  const country = hashCountry(input.countryCode);
  if (ph) userData.ph = [ph];
  if (em) userData.em = [em];
  if (country) userData.country = [country];
  if (input.fbp) userData.fbp = input.fbp;
  if (input.fbc) userData.fbc = input.fbc;
  if (input.clientIp) userData.client_ip_address = input.clientIp;
  if (input.userAgent) userData.client_user_agent = input.userAgent.slice(0, 500);
  return {
    data: [
      {
        event_name: 'Lead',
        event_time: input.eventTimeSec,
        event_id: input.eventId,
        action_source: 'website',
        ...(input.sourceUrl ? { event_source_url: input.sourceUrl } : {}),
        user_data: userData,
      },
    ],
    ...(testEventCode ? { test_event_code: testEventCode } : {}),
  };
}
