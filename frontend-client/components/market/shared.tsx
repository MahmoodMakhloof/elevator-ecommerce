"use client";

import { useCallback } from "react";
import axios from "axios";
import { useI18n } from "@/lib/i18n";
import type { PlaceInfo, ProType, Region } from "@/lib/market/types";

/** Copy, money and place names for the open market, in the visitor's language. */
export function useMarket() {
  const { locale } = useI18n();
  const ar = locale === "ar";
  const L = useCallback((arText: string, enText: string) => (ar ? arText : enText), [ar]);

  /** Any currency with its own minor units (KWD 3, IQD 0); never more digits than it has. Latin digits (ق٦). */
  const money = useCallback(
    (amount: number | string | null | undefined, currency: string, decimals = 2) => {
      const n = typeof amount === "string" ? Number(amount) : amount ?? 0;
      try {
        return new Intl.NumberFormat(ar ? "ar-EG-u-nu-latn" : "en-US", {
          style: "currency",
          currency,
          minimumFractionDigits: 0,
          maximumFractionDigits: decimals,
        }).format(Number.isFinite(n) ? (n as number) : 0);
      } catch {
        return `${n} ${currency}`;
      }
    },
    [ar],
  );

  const name = useCallback(
    (row: { nameAr?: string | null; nameEn?: string | null } | null | undefined) =>
      row ? (ar ? row.nameAr || row.nameEn : row.nameEn || row.nameAr) || "" : "",
    [ar],
  );

  const place = useCallback(
    (p: Pick<PlaceInfo, "city" | "country"> & { region: Region | null }) =>
      [p.city, name(p.region), name(p.country)].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(ar ? "، " : ", "),
    [ar, name],
  );

  const proLabel = useCallback(
    (t: ProType) => (t === "COMPANY" ? L("شركة موثّقة", "Verified company") : L("فني موثّق", "Verified technician")),
    [L],
  );

  /** "منذ 5 دقائق" / "5 minutes ago" — Latin digits in Arabic too (DESIGN_PREMIUM ق٦). */
  const ago = useCallback(
    (iso: string) => {
      const diff = (Date.now() - new Date(iso).getTime()) / 1000;
      const rtf = new Intl.RelativeTimeFormat(ar ? "ar-u-nu-latn" : "en", { numeric: "auto" });
      if (diff < 60) return rtf.format(-Math.round(diff), "second");
      if (diff < 3600) return rtf.format(-Math.round(diff / 60), "minute");
      if (diff < 86400) return rtf.format(-Math.round(diff / 3600), "hour");
      return rtf.format(-Math.round(diff / 86400), "day");
    },
    [ar],
  );

  return { L, ar, locale, money, name, place, proLabel, ago };
}

/** The API's message (string or validation list), or a fallback. */
export function apiError(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err)) {
    const m = (err.response?.data as { message?: unknown } | undefined)?.message;
    if (Array.isArray(m)) return m.filter((x) => typeof x === "string").join(" · ") || fallback;
    if (typeof m === "string" && m.trim()) return m;
  }
  return fallback;
}

/** Country flag emoji from an ISO code (🇪🇬). */
export function flag(code: string): string {
  if (!/^[A-Za-z]{2}$/.test(code)) return "";
  return String.fromCodePoint(...code.toUpperCase().split("").map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}

export const DOC_LABELS: Record<string, [string, string]> = {
  NATIONAL_ID: ["البطاقة الشخصية / الهوية", "National ID"],
  PROFESSION_PROOF: ["إثبات المهنة (كارنيه النقابة أو شهادة)", "Proof of profession (union card or certificate)"],
  COMMERCIAL_REGISTER: ["السجل التجاري", "Commercial register"],
  TAX_CARD: ["البطاقة الضريبية", "Tax card"],
  OTHER: ["مستند آخر", "Other document"],
};
