import { NotificationAlerts } from "@/components/NotificationAlerts";
import type { Metadata } from "next";
import { IBM_Plex_Sans, IBM_Plex_Sans_Arabic } from "next/font/google";
import "./globals.css";
import { AppProvider } from "@/components/providers/app-provider";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { Toaster } from "sonner";
import { LazyChatWidget } from "@/components/chat/LazyChatWidget";
import { SiteJsonLd } from "@/components/seo/SiteJsonLd";
import { WhatsAppButton } from "@/components/layout/WhatsAppButton";
import { SiteChrome } from "@/components/layout/SiteChrome";
import { getSiteConfig } from "@/lib/site-config";
import { fetchCompletedProjects, fetchReviewSummary } from "@/lib/trust/server";
import { SiteConfigProvider } from "@/components/providers/site-config-provider";
import { SITE_URL, SITE_NAME_AR, SITE_NAME_EN } from "@/lib/seo/site";
import { Analytics, AnalyticsNoScript } from "@/components/analytics/Analytics";
import {
  BING_SITE_VERIFICATION,
  GOOGLE_SITE_VERIFICATION,
} from "@/lib/analytics/config";

const plexArabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plex-arabic",
  display: "swap",
});
// Latin face: still loaded (via @font-face, swap), but not preloaded — the
// site is Arabic-first and the preload competed with the hero image (LCP).
const plexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plex-sans",
  display: "swap",
  preload: false,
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
const TITLE_AR = "مونترا — تركيب وصيانة المصاعد والكبائن وقطع الغيار في مصر";
const DESCRIPTION_AR =
  "مونترا شركة مصاعد متكاملة: تركيب مصاعد جديدة، عقود صيانة، تصميم كبائن، وقطع غيار أصلية بضمان مكتوب وتوصيل لكل المحافظات.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: TITLE_AR,
    // Per-page titles render as "<page> | <brand>".
    template: `%s | ${SITE_NAME_AR}`,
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
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE_AR,
    description: DESCRIPTION_AR,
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
      dir="rtl"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      // Font variables live on <html>: globals.css resolves --font-sans on :root,
      // so declaring them on <body> left it invalid and every page fell back to system-ui.
      className={`${plexArabic.variable} ${plexSans.variable}`}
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
        <Analytics />
      </head>
      <body className="font-sans">
        <AnalyticsNoScript />
        <SiteJsonLd config={siteConfig} reviewSummary={reviewSummary} />
        <SiteConfigProvider config={siteConfig}>
        <AppProvider>
          <NotificationAlerts />
          <div className="flex min-h-screen flex-col">
            {/* The studio is a full-screen app: no site header/footer there. */}
            <SiteChrome>
              <Header />
            </SiteChrome>
            <main className="flex-1 overflow-x-clip">
              {children}
            </main>
            <SiteChrome>
              <Footer showProjectsGallery={completedProjects.length > 0} reviewSummary={reviewSummary} />
            </SiteChrome>
          </div>
          <Toaster position="top-right" richColors />
          {/* Floating buttons would sit on the studio's canvas and inspector. */}
          <SiteChrome>
            <LazyChatWidget />
            <WhatsAppButton />
          </SiteChrome>
        </AppProvider>
        </SiteConfigProvider>
      </body>
    </html>
  );
}
