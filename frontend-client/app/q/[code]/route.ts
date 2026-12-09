import { NextResponse } from "next/server";
import { FIRST_TOUCH_COOKIE, type FirstTouch } from "@/lib/attribution/capture";
import { SITE_URL } from "@/lib/seo/site";

/**
 * A QR sticker's address: https://<site>/q/<code>.
 *
 * Records the scan on the API, remembers the first touch (cookie + the query the
 * landing page stores in localStorage) and sends the visitor to the quick
 * request page. An unknown or disabled code still lands on the request page,
 * just without a source: a printed sticker should never show an error.
 */
const API_BASE = process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422/api/v1";
const WINDOW_DAYS_FALLBACK = 30;

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ code: string }> }) {
  const { code } = await ctx.params;
  const clean = /^[A-Za-z0-9]{4,16}$/.test(code) ? code.toUpperCase() : null;
  const dest = new URL("/l/request", SITE_URL);
  if (!clean) return NextResponse.redirect(dest, 302);

  let scan: { code: string; kind: "SHOP" | "CAMPAIGN"; campaign: string | null; countryCode: string; windowDays?: number } | null = null;
  try {
    const res = await fetch(`${API_BASE}/public/growth/qr/${clean}`, { cache: "no-store", signal: AbortSignal.timeout(3000) });
    if (res.ok) scan = await res.json();
  } catch {
    scan = null;
  }
  if (!scan) return NextResponse.redirect(dest, 302);

  const touch: FirstTouch = {
    qrCode: scan.code,
    utmSource: "qr",
    utmMedium: "sticker",
    ...(scan.campaign ? { utmCampaign: scan.campaign } : {}),
    landingPath: `/q/${scan.code}`,
    capturedAt: new Date().toISOString(),
  };
  dest.searchParams.set("qr", scan.code);
  dest.searchParams.set("utm_source", "qr");
  dest.searchParams.set("utm_medium", "sticker");
  if (scan.campaign) dest.searchParams.set("utm_campaign", scan.campaign);
  if (scan.countryCode) dest.searchParams.set("c", scan.countryCode);

  const res = NextResponse.redirect(dest, 302);
  res.cookies.set(FIRST_TOUCH_COOKIE, JSON.stringify(touch), {
    path: "/",
    maxAge: (scan.windowDays ?? WINDOW_DAYS_FALLBACK) * 86400,
    sameSite: "lax",
    secure: true,
  });
  return res;
}
