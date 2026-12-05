/** Role home summaries (docs/API_V2.md §5): GET /home/technician, GET /home/company. */

export interface WaitingRequest {
  id: string;
  reference: string;
  title: string;
  lineCount: number;
  image: string | null;
  expiresAt: string;
  createdAt: string;
  offersCount: number;
  newOffersCount: number;
  bestPrice: number | null;
  currency: string;
  latestOfferAt: string | null;
}

export interface NearbyJob {
  id: string;
  reference: string;
  title: string;
  urgent: boolean;
  regionId: string | null;
  city: string | null;
  createdAt: string;
  expiresAt: string;
  category: { id: string; nameAr: string; nameEn: string } | null;
  distanceKm: number | null;
  seen: boolean;
  offered: boolean;
}

export interface TechnicianHome {
  requests: { openRequests: number; waitingForYou: number; offers: number; newOffers: number };
  waitingForYou: WaitingRequest[];
  nearbyJobs: {
    providerId: string;
    acceptingJobs: boolean;
    origin: { id: string; nameAr: string; nameEn: string } | null;
    items: NearbyJob[];
  } | null;
}

export interface CompanyHome {
  kpis: { openRequests: number; waitingForYou: number; offers: number; newOffers: number; openTenders: number };
  projectRequests: Array<{
    id: string;
    reference: string;
    title: string;
    lineCount: number;
    offersCount: number;
    newOffersCount: number;
    /** Lowest offer total; null when no offer prices a comparable set (even with offers). */
    bestTotal: number | null;
    currency: string;
    /** v2: the currency of bestTotal (falls back to `currency`). */
    bestTotalCurrency?: string | null;
    /** v2: how much of the request the best total covers. */
    bestCoverage?: { pricedLines: number; lineCount: number; coveragePct: number } | null;
    expiresAt: string;
    pricedLines: number;
    progressPct: number;
  }>;
  openTender: {
    id: string;
    reference: string;
    title: string;
    status: string;
    deadline: string;
    participantsCount: number;
    bidsCount: number;
  } | null;
  /** No team model for installation companies yet (data gap). */
  team: null;
}
