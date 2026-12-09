/**
 * SEO admin API (backend/src/growth/search-console.controller.ts): Google Search Console status,
 * the «pages that bring customers» and «keywords without a good page» reports, manual pull.
 */
import axios from "axios";

const API_URL = (typeof window === "undefined" ? process.env.API_URL : null) || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422/api/v1";

const http = axios.create({
  baseURL: API_URL,
  timeout: 120_000,
  withCredentials: true,
  headers: { "Content-Type": "application/json", "X-Montra-App": "admin" },
});
const d = <T = any>(p: Promise<{ data: T }>) => p.then((r) => r.data);
type Q = Record<string, string | number | undefined>;

export interface GscStatus {
  enabled: boolean;
  /** NOT_CONFIGURED: key/site missing in the server env. SWITCHED_OFF: `seo.gscEnabled` is 0. */
  reason: "NOT_CONFIGURED" | "SWITCHED_OFF" | null;
  siteUrl: string | null;
  lastSyncedDay: string | null;
  lastSyncedAt: string | null;
  lastFailure: { day: string; message: string | null } | null;
  storedRows: number;
  firstDay: string | null;
  lastDay: string | null;
}

export interface PageRow {
  page: string;
  clicks: number;
  impressions: number;
  ctrPct: number | null;
  position: number | null;
  requests: number;
  signups: number;
  deals: number;
  requestsPerClickPct: number | null;
}

export type GapReason = "HOME_ONLY" | "POOR_POSITION" | "LOW_CTR";
export interface GapRow {
  query: string;
  impressions: number;
  clicks: number;
  ctrPct: number | null;
  position: number | null;
  bestPage: string;
  bestPagePosition: number | null;
  reasons: GapReason[];
}

export const GAP_REASON_AR: Record<GapReason, string> = {
  HOME_ONLY: "مفيش صفحة مخصوصة (الرئيسية بس)",
  POOR_POSITION: "مش في الصفحة الأولى",
  LOW_CTR: "نقر ضعيف",
};

export const seoAdmin = {
  status: () => d<GscStatus>(http.get("/admin/seo/search-console/status")),
  pages: (q: Q) => d<{ window: { from: string; to: string }; status: GscStatus; pages: PageRow[] }>(http.get("/admin/seo/search-console/pages", { params: q })),
  gaps: (q: Q) =>
    d<{ window: { from: string; to: string }; status: GscStatus; thresholds: { minImpressions: number; poorPosition: number; lowCtrPct: number }; truncated: boolean; gaps: GapRow[] }>(
      http.get("/admin/seo/search-console/gaps", { params: q }),
    ),
  sync: (days: number) => d<{ ok: boolean; reason: string | null; message?: string; days: Array<{ day: string; rows: number }> }>(http.post("/admin/seo/search-console/sync", { days })),
};
