/**
 * Pilot scope, waitlist and the deal-confirmation reward offer (backend/src/ops,
 * docs/PILOT.md, docs/DEAL_REWARD.md). Exported from @montra/core as `pilotApi`.
 * Everything is open when the API says so or cannot be reached.
 */
import { http } from './http';

export const PILOT_SECTIONS = ['market', 'store', 'technicians', 'tenders', 'used', 'projects', 'studio'] as const;
export type PilotSection = (typeof PILOT_SECTIONS)[number];

export interface PilotScope {
  hiddenSections: PilotSection[];
}

export const OPEN_PILOT: PilotScope = { hiddenSections: [] };

export function parsePilot(raw: unknown): PilotScope {
  const list = raw && typeof raw === 'object' ? (raw as { hiddenSections?: unknown }).hiddenSections : null;
  if (!Array.isArray(list)) return OPEN_PILOT;
  return { hiddenSections: list.filter((s): s is PilotSection => (PILOT_SECTIONS as readonly string[]).includes(String(s))) };
}

export function isSectionOpen(scope: PilotScope | null | undefined, section: PilotSection): boolean {
  return !scope || !scope.hiddenSections.includes(section);
}

export async function scope(signal?: AbortSignal): Promise<PilotScope> {
  try {
    return parsePilot(await http.get<unknown>('/public/pilot', undefined, { signal, auth: false }));
  } catch {
    return OPEN_PILOT;
  }
}

export function joinWaitlist(input: { countryCode: string; regionId?: string; city?: string; phone: string; section?: PilotSection }): Promise<{ ok: true }> {
  return http.post<{ ok: true }>('/public/pilot/waitlist', input, { auth: false });
}

/** Reward the «did you buy?» card may promise in a country (amount null = none). */
export function dealRewardOffer(countryCode: string, signal?: AbortSignal): Promise<{ amount: number | null; currency: string | null }> {
  return http.get('/public/deal-reward', { country: countryCode }, { signal, auth: false });
}

/** API refusals a request form turns into the waitlist prompt. */
export function pilotRefusalCode(err: unknown): 'PILOT_OUT_OF_AREA' | 'PILOT_SECTION_CLOSED' | null {
  const e = err as { code?: unknown; body?: { code?: unknown }; data?: { code?: unknown } } | null;
  const code = e?.code ?? e?.body?.code ?? e?.data?.code;
  return code === 'PILOT_OUT_OF_AREA' || code === 'PILOT_SECTION_CLOSED' ? code : null;
}

/** The server's own wording for a pilot refusal (its `message`), or '' when it sent none. */
export function pilotRefusalMessage(err: unknown): string {
  const body = (err as { body?: unknown } | null)?.body;
  const m = body && typeof body === 'object' ? (body as { message?: unknown }).message : undefined;
  return typeof m === 'string' ? m.trim() : '';
}
