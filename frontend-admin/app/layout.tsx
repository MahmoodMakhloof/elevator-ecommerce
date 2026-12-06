import type { Metadata } from "next";
import { Tajawal } from "next/font/google";
import { Toaster } from "react-hot-toast";
import { AuthProvider } from "@/components/providers/auth-provider";
import { ADMIN_DIRECTION } from "@/lib/i18n";
import { THEME_INIT_SCRIPT } from "@/lib/theme/theme-constants";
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

export const metadata: Metadata = {
  // Private dashboard — never indexable.
  robots: { index: false, follow: false },
  title: "لوحة الإدارة - مونترا",
  description: "لوحة إدارة المنصة",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir={ADMIN_DIRECTION} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body
        className={`${appFont.variable} ${appFont.className} antialiased`}
      >
        <MonitoringInit />
        <UsageTracker />
        <AuthProvider>
          {children}
        </AuthProvider>
        <Toaster
          position="top-left"
          toastOptions={{
            className: "!bg-card !text-card-foreground !border !border-border !shadow-md !rounded-md",
            duration: 4000,
          }}
        />
      </body>
    </html>
  );
}
