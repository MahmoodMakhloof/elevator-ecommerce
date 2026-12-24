/**
 * «المؤشرات» admin API (backend/src/analytics: GET /admin/metrics).
 * Own axios instance with the admin session headers (same pattern as lib/market-complete.ts).
 */
import axios from "axios";

const API_URL = (typeof window === "undefined" ? process.env.API_URL : null) || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422/api/v1";

const http = axios.create({
  baseURL: API_URL,
  timeout: 60_000,
  withCredentials: true,
  headers: { "Content-Type": "application/json", "X-Montra-App": "admin" },
});

export type Surface = "CUSTOMER_APP" | "BUSINESS_APP" | "WEB_CLIENT" | "WEB_TRADER" | "WEB_ADMIN";

export const SURFACE_AR: Record<Surface, string> = {
  CUSTOMER_APP: "تطبيق مونترا (العملاء)",
  BUSINESS_APP: "تطبيق مونترا للأعمال",
  WEB_CLIENT: "الموقع (العملاء ومقدمو الخدمة)",
  WEB_TRADER: "بوابة التجار",
  WEB_ADMIN: "لوحة الإدارة",
};

export interface NorthStarWeek {
  weekStart: string;
  open: number;
  used: number;
  services: number;
  total: number;
}

export interface FunnelStep {
  key: string;
  label: string;
  count: number;
  fromPrevious: number | null;
  fromFirst: number | null;
}

export interface MetricsOverview {
  window: { from: string; to: string; countryCode: string | null };
  /** When counting was started afresh (null: everything counts). */
  countFrom: string | null;
  northStar: {
    series: NorthStarWeek[];
    total: number;
    weeklyAverage: number;
    lastFullWeek: NorthStarWeek | null;
    changePct: number | null;
    thisWeekSoFar: NorthStarWeek | null;
  };
  funnels: Array<{ market: string; label: string; steps: FunnelStep[] }>;
  activeUsers: {
    bySurface: Array<{ surface: Surface; users: number; signedIn: number; events: number }>;
    daily: Array<Record<string, number | string>>;
  };
}

export const metricsAdmin = {
  /** `all: "1"` also shows what came before the counting start. */
  overview: (q: { from?: string; to?: string; countryCode?: string; all?: "1" }) =>
    http.get<MetricsOverview>("/admin/metrics", { params: q }).then((r) => r.data),
  /** Count from this moment; the earlier activity stays recorded. */
  restart: () => http.post<{ countFrom: string }>("/admin/metrics/restart").then((r) => r.data),
};
