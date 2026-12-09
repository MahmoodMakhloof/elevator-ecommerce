/**
 * The customer's signed tracking link (/t/<token>, no account): API calls for GET
 * /public/market/t/:token and the explicit contact reveal. Plain fetch, no cookies, no auth.
 * Backend rules: docs/OPEN_MARKET.md «التتبع بلا تسجيل».
 */

export interface TrackOffer {
  id: string;
  total?: number | null;
  minPrice?: number | string | null;
  deliveryDays?: number | null;
  note?: string | null;
  contacted: boolean;
  contactMasked?: boolean;
  contact: null | { phone: string | null; whatsapp: string | null; whatsappUrl: string | null; address: string | null };
  trader: { companyName: string; rating?: number | null; ratingCount?: number | null; isVerified?: boolean };
}

export interface TrackRequest {
  id: string;
  reference?: string | null;
  title: string;
  description?: string | null;
  status: string;
  images?: string[];
  expiresAt: string;
  country?: { currency: string; currencyDecimals: number } | null;
  offers: TrackOffer[];
}

export interface TrackView {
  request: TrackRequest;
  link: { expiresAt: string; claimable: boolean };
}

export interface TrackContact {
  phone: string | null;
  whatsapp: string | null;
  whatsappUrl: string | null;
}

export class TrackError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
  ) {
    super(code);
    this.name = "TrackError";
  }
}

const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422/api/v1").replace(/\/+$/, "");

async function call<T>(token: string, path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/public/market/t/${encodeURIComponent(token)}${path}`, {
      ...init,
      cache: "no-store",
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
  } catch {
    throw new TrackError("NETWORK", 0);
  }
  const body = (await res.json().catch(() => ({}))) as { code?: string };
  if (!res.ok) throw new TrackError(body.code || `HTTP_${res.status}`, res.status);
  return body as T;
}

export const fetchTrack = (token: string) => call<TrackView>(token, "");
export const revealTrackContact = (token: string, offerId: string) =>
  call<TrackContact>(token, `/offers/${encodeURIComponent(offerId)}/contact`, { method: "POST" });

/** Where «افتح في حسابي» goes: phone sign-in, then the same request in the account. */
export const claimHref = (requestId: string) => `/login?redirect=${encodeURIComponent(`/market/requests/${requestId}`)}`;
