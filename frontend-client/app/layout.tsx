import { NotificationAlerts } from "@/components/NotificationAlerts";
import type { Metadata } from "next";
import { Tajawal } from "next/font/google";
import "./globals.css";
import { MonitoringInit } from "@/lib/monitoring";
import { UsageTracker } from "@/lib/analytics/usage";
import { AppProvider } from "@/components/providers/app-provider";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { Toaster } from "sonner";
import { LazyChatWidget } from "@/components/chat/LazyChatWidget";
import { SiteJsonLd } from "@/components/seo/SiteJsonLd";
import { HelpFab } from "@/components/layout/HelpFab";
import { SiteChrome } from "@/components/layout/SiteChrome";
import { BottomNav } from "@/components/layout/BottomNav";
import { FocusGate } from "@/components/layout/FocusGate";
import { ActingBar } from "@/components/layout/ActingBar";
import { SessionHintSync } from "@/components/layout/SessionHintSync";
import { SESSION_HINT_SCRIPT } from "@/lib/home/session-hint";
import { getSiteConfig } from "@/lib/site-config";
import { fetchCompletedProjects, fetchReviewSummary } from "@/lib/trust/server";
import { SiteConfigProvider } from "@/components/providers/site-config-provider";
import { ORG_NAME_AR, SITE_URL, SITE_NAME_AR, SITE_NAME_EN } from "@/lib/seo/site";
import { Analytics, AnalyticsNoScript } from "@/components/analytics/Analytics";
import { AttributionCapture } from "@/components/analytics/AttributionCapture";
import {
  BING_SITE_VERIFICATION,
  GOOGLE_SITE_VERIFICATION,
} from "@/lib/analytics/config";

// Arabic and Latin: Tajawal (the owner preferred it to IBM Plex Sans Arabic).
// Tajawal has no 600, so semibold text renders at the nearest heavier weight (700).
const appFont = Tajawal({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "700", "800"],
  variable: "--font-tajawal",
  display: "swap",
});

/**
 * Metadata and <html lang/dir> are Arabic, statically.
 *
 * They used to be read from the `preferred-locale` cookie. Calling cookies()
 * in the ROOT LAYOUT opts every route in the app out of static rendering, so
 * `export const revalidate` on the product and category pages never took
 * effect and all 1,291 product pages were server-rendered on every crawl and
 * every visit, uncacheable at the CDN.
 *
 * Nothing was gained for it: the locale lives in a cookie, so Googlebot only
 * ever saw Arabic anyway, and serving different content per cookie on one URL
 * is a duplicate-content problem rather than a feature. Arabic is the
 * canonical, indexable version; the English toggle is a client-side
 * convenience, applied before paint by the script in <head> below and kept in
 * sync by I18nProvider.
 */
const TITLE_AR = "مونترا ماركت بليس — قطع غيار المصاعد والكبائن والمشاريع";
const DESCRIPTION_AR =
  "السوق المفتوح للمصاعد في العالم العربي: اطلب عروض أسعار لقطع الغيار من تجار موثّقين، صمّم كابينتك، وقارن عروض الفنيين وشركات التركيب والصيانة. مجاني للعملاء.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: TITLE_AR,
    // Per-page titles render as "<page> | <brand>": the short name, as on the product and category pages, so the page's
    // own words are not cut in a search result.
    template: `%s | ${ORG_NAME_AR}`,
  },
  description: DESCRIPTION_AR,
  applicationName: SITE_NAME_AR,
  openGraph: {
    type: "website",
    siteName: SITE_NAME_AR,
    locale: "ar_EG",
    title: TITLE_AR,
    description: DESCRIPTION_AR,
    url: SITE_URL,
    // Default share image (app/og/route.tsx); pages with their own image override it.
    images: [{ url: "/og", width: 1200, height: 630, alt: SITE_NAME_AR }],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE_AR,
    description: DESCRIPTION_AR,
    images: ["/og"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large" },
  },
  // Search Console / Bing ownership proof. Both are env-driven and omitted
  // entirely when unset, so no empty <meta> is ever rendered.
  ...(GOOGLE_SITE_VERIFICATION || BING_SITE_VERIFICATION
    ? {
        verification: {
          ...(GOOGLE_SITE_VERIFICATION
            ? { google: GOOGLE_SITE_VERIFICATION }
            : {}),
          ...(BING_SITE_VERIFICATION
            ? { other: { "msvalidate.01": BING_SITE_VERIFICATION } }
            : {}),
        },
      }
    : {}),
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // One fetch per render pass: the footer, the WhatsApp button and the
  // structured data all read the same admin-managed values.
  const [siteConfig, reviewSummary, completedProjects] = await Promise.all([
    getSiteConfig(),
    fetchReviewSummary(),
    fetchCompletedProjects(),
  ]);

  return (
    <html
      lang="ar"
      dir="auto"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
    >
      <head>
        {/*
          Applies a saved non-Arabic locale before first paint, so an English
          reader never sees a flash of RTL. Same shape as the theme script
          below. I18nProvider owns it from hydration onward.
        */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{var l=localStorage.getItem('preferred-locale');if(!l){var m=document.cookie.match(/(?:^|;\\s*)preferred-locale=(ar|en)(?:;|$)/);l=m&&m[1];}if(l==='en'){document.documentElement.lang='en';document.documentElement.dir='ltr';}}catch(e){}})();",
          }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{var raw=localStorage.getItem('montra-theme');if(!raw)return;var dark=raw==='dark';try{var p=JSON.parse(raw);dark=!!(p&&p.state&&p.state.theme==='dark');}catch(e){}if(dark)document.documentElement.classList.add('dark');}catch(e){}})();",
          }}
        />
        {/* Signed in last time? Hide the guest-only home blocks before paint (lib/home/session-hint). */}
        <script dangerouslySetInnerHTML={{ __html: SESSION_HINT_SCRIPT }} />
        <Analytics />
      </head>
      <body className={`${appFont.variable} ${appFont.className}`}>
        <AnalyticsNoScript />
        <AttributionCapture />
        <MonitoringInit />
        <UsageTracker />
        <SiteJsonLd config={siteConfig} reviewSummary={reviewSummary} />
        <SiteConfigProvider config={siteConfig}>
        <AppProvider>
          <SessionHintSync />
          <NotificationAlerts />
          {/* The mobile bottom bar (BottomNav) overlays the page: pad for it. */}
          <div className="flex min-h-screen flex-col pb-[var(--bottom-nav-h)]">
            <ActingBar />
            {/* The studio is a full-screen app: no site header/footer there. */}
            <SiteChrome>
              <Header />
            </SiteChrome>
            <main className="flex-1 overflow-x-clip">
              {children}
            </main>
            <SiteChrome>
              <FocusGate>
                <Footer showProjectsGallery={completedProjects.length > 0} />
              </FocusGate>
            </SiteChrome>
          </div>
          {/* The one toaster: bottom-centre, above the tab bar / page bar, clear of the header cart badge. */}
          <Toaster
            position="bottom-center"
            richColors
            dir="auto"
            containerAriaLabel="الإشعارات"
            // The action («عرض السلة») uses the brand button, not sonner's default black.
            toastOptions={{ classNames: { actionButton: "!bg-primary !text-primary-foreground !font-semibold" } }}
            offset={{ bottom: "calc(var(--bottom-nav-h, 0px) + var(--page-bar-h, 0px) + 12px)" }}
            mobileOffset={{ bottom: "calc(var(--bottom-nav-h, 0px) + var(--page-bar-h, 0px) + 12px)" }}
          />
          {/* Floating buttons would sit on the studio's canvas and inspector. */}
          <SiteChrome>
            <FocusGate>
              <LazyChatWidget />
              {/* One «مساعدة» button: the assistant + WhatsApp (replaced the two stacked bubbles). */}
              <HelpFab />
            </FocusGate>
            <BottomNav />
          </SiteChrome>
        </AppProvider>
        </SiteConfigProvider>
      </body>
    </html>
  );
}
