/**
 * GROWTH admin API (backend/src/growth/growth-kpis.controller.ts): fast-offer KPIs,
 * campaign spend and the Excel export. Own axios instance with the admin session headers
 * (same pattern as lib/market-complete.ts).
 */
import axios from "axios";

const API_URL = (typeof window === "undefined" ? process.env.API_URL : null) || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422/api/v1";

const http = axios.create({
  baseURL: API_URL,
  timeout: 60_000,
  withCredentials: true,
  headers: { "Content-Type": "application/json", "X-Montra-App": "admin" },
});
const d = <T = any>(p: Promise<{ data: T }>) => p.then((r) => r.data);
type Q = Record<string, string | number | undefined>;

export const SOURCE_CHANNEL_AR: Record<string, string> = {
  ADS: "إعلانات",
  QR: "ملصق QR",
  REFERRAL: "دعوة زميل",
  SEO: "بحث (SEO)",
  WHATSAPP: "واتساب",
  PHONE: "مكالمة",
  DIRECT: "مباشر",
  OTHER: "أخرى",
};
export const SOURCE_CHANNELS = Object.keys(SOURCE_CHANNEL_AR);

export interface MoneyLine { currency: string; amount: number }
export interface FunnelRow {
  key: string;
  nameAr?: string | null;
  nameEn?: string | null;
  contacts: number | null;
  requests: number;
  withOffer: number;
  withOfferPct: number | null;
  fastFirst: number;
  fastFirstSettled: number;
  fastFirstPct: number | null;
  bought: number;
  boughtPct: number | null;
}
export interface ConciergeKpis {
  funnel: {
    firstOfferMinutes: number;
    contactsAvailable: boolean;
    total: FunnelRow;
    byChannel: FunnelRow[];
    byRegion: FunnelRow[];
    deals: { count: number; withAmount: number; value: MoneyLine[]; average: MoneyLine[]; conciergeCount: number; conciergeValue: MoneyLine[]; margin: MoneyLine[] };
  };
  replies: {
    link: { replies: number; traders: number; avgReplyMinutes: number | null };
    app: { replies: number; traders: number; avgReplyMinutes: number | null };
    linkSharePct: number | null;
  };
}

export interface GrowthReport {
  generatedAt: string;
  window: { from: string; to: string; days: number };
  filters: { countryCode: string | null; regionId: string | null; categoryId: string | null; channel: string | null };
  truncated: boolean;
  rowCap: number;
  requests: {
    target: { offers: number; minutes: number };
    total: number;
    settled: number;
    pending: number;
    reachedTarget: number;
    reachedTargetPct: number | null;
    withOffer: number;
    firstOfferMinutes: { median: number | null; p90: number | null; sample: number };
    noOffer: number;
    noOfferPct: number | null;
    weekly: Array<{ week: string; requests: number; settled: number; reachedTarget: number; reachedTargetPct: number | null }>;
  };
  returning: { cohort: number; windows: Array<{ days: number; eligible: number; returned: number; returnedPct: number | null }> };
  sources: {
    totals: Array<{ channel: string; requests: number; signups: number }>;
    costAvailable: boolean;
    cost: Array<{ countryCode: string; channel: string; campaign: string | null; currency: string; spend: number; requests: number; costPerRequest: number | null }>;
  };
  concierge: ConciergeKpis;
  traders: {
    dispatched: number;
    active: number;
    dispatches: number;
    responseRatePct: number | null;
    minAnswered: number;
    slowest: Array<{ trader: { id: string; companyName: string | null; countryCode?: string; isVerified?: boolean }; received: number; answered: number; responseRatePct: number | null; avgReplyMinutes: number }>;
  };
}

export interface SpendEntry {
  id: string;
  channel: string;
  campaign: string | null;
  countryCode: string;
  currency: string;
  amount: number;
  periodStart: string;
  periodEnd: string;
  note: string | null;
}

export const growthAdmin = {
  kpis: (q: Q) => d<GrowthReport>(http.get("/admin/growth/kpis", { params: q })),
  exportXlsx: async (q: Q) => {
    const res = await http.get("/admin/growth/export", { params: q, responseType: "blob" });
    const url = URL.createObjectURL(res.data as Blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `montra-growth-${q.from ?? ""}_${q.to ?? ""}.xlsx`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5_000);
  },
  spend: (countryCode?: string) => d<SpendEntry[]>(http.get("/admin/growth/spend", { params: countryCode ? { countryCode } : {} })),
  addSpend: (body: { channel: string; campaign?: string; countryCode: string; amount: number; periodStart: string; periodEnd: string; note?: string }) =>
    d<SpendEntry>(http.post("/admin/growth/spend", body)),
  removeSpend: (id: string) => d(http.delete(`/admin/growth/spend/${encodeURIComponent(id)}`)),
};
