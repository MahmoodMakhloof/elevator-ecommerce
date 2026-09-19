import type { Metadata } from "next";
import { Inter, Tajawal } from "next/font/google";
import { Toaster } from "react-hot-toast";
import { AuthProvider } from "@/components/providers/auth-provider";
import { I18nProvider } from "@/lib/i18n";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const tajawal = Tajawal({
  variable: "--font-tajawal",
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "700"]
});

export const metadata: Metadata = {
  // Private dashboard — never indexable.
  robots: { index: false, follow: false },
  title: "Trader Dashboard - Montra",
  description: "Manage your products, orders, and grow your business",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <body
        className={`${tajawal.variable} ${inter.variable} ${tajawal.className} antialiased`}
      >
        <I18nProvider>
          <AuthProvider>
            {children}
          </AuthProvider>
          <Toaster position="top-center" />
        </I18nProvider>
      </body>
    </html>
  );
}
