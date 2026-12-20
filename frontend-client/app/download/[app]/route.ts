import { NextResponse } from "next/server";
import { SITE_URL } from "@/lib/seo/site";

/**
 * «حمّل التطبيق»: /download/customer and /download/business.
 *
 * A store listing wins when it is configured (NEXT_PUBLIC_APP_ANDROID_URL for
 * the customer app, NEXT_PUBLIC_APP_BUSINESS_ANDROID_URL for the business
 * app). Until then the newest Android build published by «Mobile · APK» as a
 * GitHub release (tag apk-<app>-<sha>, one .apk asset) is served. If neither
 * can be found the visitor lands on the home page's app section, never on an
 * error.
 */
const REPO = "MahmoodMakhloof/elevator-ecommerce";
const STORE: Record<string, string | undefined> = {
  customer: process.env.NEXT_PUBLIC_APP_ANDROID_URL?.trim(),
  business: process.env.NEXT_PUBLIC_APP_BUSINESS_ANDROID_URL?.trim(),
};

interface Release {
  tag_name: string;
  draft: boolean;
  assets: { name: string; browser_download_url: string }[];
}

export async function GET(_req: Request, ctx: { params: Promise<{ app: string }> }) {
  const { app } = await ctx.params;
  const fallback = new URL("/#app", SITE_URL);
  if (app !== "customer" && app !== "business") return NextResponse.redirect(fallback, 302);
  const store = STORE[app];
  if (store) return NextResponse.redirect(store, 302);

  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=30`, {
      headers: { Accept: "application/vnd.github+json" },
      // GitHub allows 60 anonymous calls an hour per server: ten minutes is plenty fresh.
      next: { revalidate: 600 },
      signal: AbortSignal.timeout(4000),
    });
    if (res.ok) {
      const releases = (await res.json()) as Release[];
      const latest = releases.find((r) => !r.draft && r.tag_name.startsWith(`apk-${app}-`));
      const apk = latest?.assets.find((a) => a.name.endsWith(".apk"));
      if (apk) return NextResponse.redirect(apk.browser_download_url, 302);
    }
  } catch {
    // fall through to the home page
  }
  return NextResponse.redirect(fallback, 302);
}
