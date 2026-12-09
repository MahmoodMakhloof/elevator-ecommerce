/**
 * Growth admin API (backend/src/growth/growth-qr.controller.ts): QR stickers.
 * Its own axios instance with the admin session headers (same pattern as lib/market-complete.ts).
 */
import axios from "axios";

const API_URL = (typeof window === "undefined" ? process.env.API_URL : null) || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422/api/v1";

const http = axios.create({
  baseURL: API_URL,
  timeout: 30_000,
  withCredentials: true,
  headers: { "Content-Type": "application/json", "X-Montra-App": "admin" },
});

export type QrKind = "SHOP" | "CAMPAIGN";

export interface GrowthQr {
  id: string;
  kind: QrKind;
  code: string;
  label: string;
  traderId: string | null;
  campaign: string | null;
  countryCode: string;
  isActive: boolean;
  scans: number;
  lastScanAt: string | null;
  createdAt: string;
  /** https://<site>/q/<code>: what the sticker encodes. */
  url: string;
  requests: number;
  signups: number;
}

export const QR_KIND_AR: Record<QrKind, string> = { SHOP: "ملصق محل تاجر", CAMPAIGN: "ملصق عام (حملة / غرفة ماكينة)" };

export const growthQr = {
  list: () => http.get<GrowthQr[]>("/admin/growth/qr").then((r) => r.data),
  create: (body: { kind: QrKind; label: string; traderId?: string; campaign?: string; countryCode?: string }) =>
    http.post<GrowthQr>("/admin/growth/qr", body).then((r) => r.data),
  update: (id: string, body: { isActive?: boolean; label?: string }) => http.patch(`/admin/growth/qr/${id}`, body).then((r) => r.data),
};
