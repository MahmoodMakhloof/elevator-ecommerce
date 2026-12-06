import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Tajawal } from "next/font/google";
import { Toaster } from "react-hot-toast";
import { AuthProvider } from "@/components/providers/auth-provider";
import { I18nProvider } from "@/lib/i18n";
import { LOCALE_COOKIE, dirFor, isLocale, type Locale } from "@/lib/i18n/types";
import { THEME_INIT_SCRIPT } from "@/lib/theme-constants";
import "./globals.css";
import { MonitoringInit } from "@/lib/monitoring";
import { UsageTracker } from "@/lib/analytics/usage";

// Arabic and Latin: Tajawal (the owner preferred it to IBM Plex Sans Arabic).
// Tajawal has no 600, so semibold text renders at the nearest heavier weight (700).
const appFont = Tajawal({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "700", "800"],
  variable: "--font-tajawal",
  display: "swap",
});

async function getServerLocale(): Promise<Locale> {
  const value = (await cookies()).get(LOCALE_COOKIE)?.value;
  return isLocale(value) ? value : "ar";
}

export async function generateMetadata(): Promise<Metadata> {
  const isEn = (await getServerLocale()) === "en";
  return {
    title: isEn ? "Montra — Supplier portal" : "مونترا — بوابة الموردين",
    description: isEn
      ? "Follow your orders, prices and your account with the platform."
      : "تابع طلباتك وأسعارك وحسابك مع المنصة.",
    robots: { index: false, follow: false },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getServerLocale();

  return (
    <html lang={locale} dir={dirFor(locale)} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className={`${appFont.variable} ${appFont.className} antialiased`}>
        <MonitoringInit />
        <UsageTracker />
        <I18nProvider initialLocale={locale}>
          <AuthProvider>{children}</AuthProvider>
          <Toaster
            position="top-center"
            toastOptions={{
              className: "!bg-popover !text-popover-foreground !border !border-border !shadow-lg !rounded-md !text-sm",
            }}
          />
        </I18nProvider>
      </body>
    </html>
  );
}
