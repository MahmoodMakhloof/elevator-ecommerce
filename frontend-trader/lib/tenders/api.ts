/**
 * Tenders — the bidder half for the trader portal: approved parts traders may
 * join and bid on tenders that want SUPPLY (docs/TENDERS.md "Who may bid").
 * Mirrors frontend-client/lib/tenders/api.ts (bidders + files), with the
 * trader-portal session (cookie + X-Montra-App: trader).
 */
import axios from "axios";
import { apiClient } from "@/lib/api/client";
import type { BidInput, BidderTender, BrowseRow, Eligibility, ParticipationRow, PayMethod, PayResult, TenderFile, TenderPayment } from "./types";

const API_URL =
  (typeof window === "undefined" ? process.env.API_URL : null) || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422/api/v1";

const http = axios.create({
  baseURL: API_URL,
  timeout: 30_000,
  withCredentials: true,
  headers: { "Content-Type": "application/json", "X-Montra-App": "trader" },
});

// Team members (SALES) browse and bid for the business they act for: same X-Business-Id as the main client.
http.interceptors.request.use((config) => {
  const businessId = apiClient.getBusinessId();
  if (businessId) config.headers.set("X-Business-Id", businessId);
  return config;
});

const enc = encodeURIComponent;

/** The bid DTO whitelists url/name/size/mime only (forbidNonWhitelisted): an uploaded file's `id` would be a 400. */
const fileBody = (f: TenderFile) => ({ url: f.url, name: f.name, size: f.size, mime: f.mime });
type Paged<T> = { items: T[]; total: number; page: number; pageSize: number };

export interface ServiceCategory {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  group: "ELEVATOR" | "SITE_WORKS" | "ENGINEERING" | "LOGISTICS";
}

export const tendersApi = {
  eligibility: async (): Promise<Eligibility> => (await http.get("/bidder/tenders/eligibility")).data,
  browse: async (params: { countryCode?: string; service?: string; page?: number }): Promise<Paged<BrowseRow> & { countryCode: string | null }> =>
    (await http.get("/bidder/tenders", { params })).data,
  participations: async (): Promise<{ items: ParticipationRow[] }> => (await http.get("/bidder/tenders/mine")).data,
  get: async (id: string): Promise<BidderTender> => (await http.get(`/bidder/tenders/${enc(id)}`)).data,
  join: async (id: string, method: PayMethod): Promise<PayResult & { detail: BidderTender }> => (await http.post(`/bidder/tenders/${enc(id)}/join`, { method })).data,
  bid: async (id: string, input: BidInput): Promise<BidderTender> => (await http.put(`/bidder/tenders/${enc(id)}/bid`, { ...input, ...(input.attachments ? { attachments: input.attachments.map(fileBody) } : {}) })).data,
  withdraw: async (id: string): Promise<BidderTender> => (await http.post(`/bidder/tenders/${enc(id)}/bid/withdraw`)).data,
  /** Winner: «المشروع ماشي؟» (ON_TRACK | DELAYED | STOPPED) and the rating of the customer. */
  progress: async (id: string, status: "ON_TRACK" | "DELAYED" | "STOPPED"): Promise<BidderTender> => (await http.post(`/bidder/tenders/${enc(id)}/progress`, { status })).data,
  rateCustomer: async (id: string, rating: number, comment?: string): Promise<BidderTender> => (await http.post(`/bidder/tenders/${enc(id)}/rate-customer`, { rating, comment })).data,
  submitReceipt: async (paymentId: string, proofImageUrl: string): Promise<TenderPayment> =>
    (await http.post(`/tenders/payments/${enc(paymentId)}/receipt`, { proofImageUrl })).data,
  uploadReceipt: async (file: File): Promise<{ url: string }> => {
    const fd = new FormData();
    fd.append("file", file);
    return (await http.post("/upload/receipt", fd, { headers: { "Content-Type": undefined }, timeout: 120_000 })).data;
  },
  upload: async (file: File): Promise<TenderFile> => {
    const fd = new FormData();
    fd.append("file", file);
    return (await http.post("/tender-files", fd, { headers: { "Content-Type": undefined }, timeout: 180_000 })).data;
  },
  /** A 5-minute signed link for a private file. */
  fileLink: async (url: string): Promise<{ url: string; name: string }> => {
    const name = url.split("?")[0].split("/").pop() ?? "";
    return (await http.post(`/tender-files/${enc(name)}/link`)).data;
  },
  /** Service categories (labels for «services wanted»), cached per country. */
  categories: async (countryCode?: string | null): Promise<ServiceCategory[]> =>
    (await http.get("/service-categories", { params: countryCode ? { countryCode } : {} })).data,
};

export function apiError(err: unknown, fallback: string): string {
  const e = err as { response?: { data?: { message?: unknown } } };
  const m = e?.response?.data?.message;
  if (typeof m === "string" && m) return m;
  if (Array.isArray(m) && typeof m[0] === "string") return m[0];
  return fallback;
}
