/**
 * Role home summaries (backend docs/API_V2.md §5): one call per Home.
 * Both resolve `null` on an API without them (404/405/501) so the Homes fall
 * back to the list endpoints the app already uses.
 */

import { http, isApiError } from './http';
import type { IsoDate, Money } from './types';

export interface HomeRequestCounts {
  openRequests: number;
  /** ≥ 1 offer and no contact yet. */
  waitingForYou: number;
  offers: number;
  /** Received in the last 24 h. */
  newOffers: number;
}

export interface WaitingRequest {
  id: string;
  reference: string;
  title: string;
  lineCount: number;
  image: string | null;
  expiresAt: IsoDate;
  createdAt: IsoDate;
  offersCount: number;
  newOffersCount: number;
  bestPrice: Money | null;
  currency: string;
  latestOfferAt: IsoDate | null;
}

export interface NearbyJob {
  id: string;
  reference: string;
  title: string;
  urgent: boolean;
  regionId: string | null;
  city: string | null;
  createdAt: IsoDate;
  expiresAt: IsoDate;
  category: { id: string; nameAr: string; nameEn: string } | null;
  distanceKm: number | null;
  seen: boolean;
  offered: boolean;
}

export interface TechnicianHome {
  requests: HomeRequestCounts;
  waitingForYou: WaitingRequest[];
  nearbyJobs: {
    providerId: string;
    acceptingJobs: boolean;
    origin: { id: string; nameAr: string; nameEn: string } | null;
    items: NearbyJob[];
  } | null;
}

export interface CompanyProjectRequest {
  id: string;
  reference: string;
  title: string;
  lineCount: number;
  offersCount: number;
  newOffersCount: number;
  /** Null when no offer prices the request yet (even with offers). */
  bestTotal: Money | null;
  /** V2: currency of bestTotal (falls back to `currency`). */
  bestTotalCurrency?: string | null;
  /** V2: how much of the request the best total covers. */
  bestCoverage?: { pricedLines: number; lineCount: number; coveragePct: number } | null;
  currency: string;
  expiresAt: IsoDate;
  pricedLines: number;
  progressPct: number;
}

export interface CompanyHome {
  kpis: HomeRequestCounts & { openTenders: number };
  projectRequests: CompanyProjectRequest[];
  openTender: { id: string; reference: string; title: string; status: string; deadline: IsoDate; participantsCount: number; bidsCount: number } | null;
  /** No team model yet (always null for now). */
  team: unknown | null;
}

async function optional<T>(path: string, signal?: AbortSignal): Promise<T | null> {
  try {
    return await http.get<T>(path, undefined, { signal });
  } catch (err) {
    if (isApiError(err) && (err.status === 404 || err.status === 405 || err.status === 501)) return null;
    throw err;
  }
}

/** «أهم عملائنا» logo published by the admin (GET /client/showcase-clients, public; web ClientsSection). */
export interface ShowcaseClient {
  id: string;
  name: string;
  nameAr: string | null;
  logo: string;
  website: string | null;
}

/** Published client logos; rows without a logo are dropped (as on the web). */
export async function showcaseClients(signal?: AbortSignal): Promise<ShowcaseClient[]> {
  const res = await http.get<{ items?: ShowcaseClient[] }>('/client/showcase-clients', undefined, { signal, auth: false });
  return Array.isArray(res?.items) ? res.items.filter((c) => typeof c.logo === 'string' && !!c.logo) : [];
}

/**
 * How many verified traders have a public page (GET /public/traders: slug rows only, no
 * contact data; the web home's «تاجر موثّق» number). Only the count is used.
 */
export async function publicTraderCount(signal?: AbortSignal): Promise<number> {
  const rows = await http.get<unknown[]>('/public/traders', undefined, { signal, auth: false });
  return Array.isArray(rows) ? rows.length : 0;
}

export const technicianHome =(signal?: AbortSignal) => optional<TechnicianHome>('/home/technician', signal);
export const companyHome = (signal?: AbortSignal) => optional<CompanyHome>('/home/company', signal);
