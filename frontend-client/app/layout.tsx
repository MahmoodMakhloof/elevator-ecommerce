import { NotificationAlerts } from "@/components/NotificationAlerts";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Inter, Tajawal } from "next/font/google";
import "./globals.css";
import { AppProvider } from "@/components/providers/app-provider";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { Toaster } from "sonner";
import { ChatWidget } from "@/components/chat/ChatWidget";
import { SiteJsonLd } from "@/components/seo/SiteJsonLd";
import { SITE_URL, SITE_NAME_AR, SITE_NAME_EN } from "@/lib/seo/site";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const tajawal = Tajawal({
  subsets: ["arabic", "latin"],
  variable: "--font-tajawal",
  weight: ["400", "500", "700"]
});

async function getServerLocale(): Promise<"ar" | "en"> {
  const cookieStore = await cookies();
  return cookieStore.get("preferred-locale")?.value === "en" ? "en" : "ar";
}

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale();
  const isEn = locale === "en";

  const title = isEn
    ? "Montra Marketplace — Elevator parts, cabins & projects"
    : "مونترا ماركت بليس — قطع غيار المصاعد والكبائن والمشاريع";
  const description = isEn
    ? "Upload your bill of materials and receive competitive quotes from verified suppliers. The smart way to source elevator parts, cabins and projects in Egypt."
    : "ارفع قائمة المواد الخاصة بك واحصل على عروض أسعار تنافسية من موردين معتمدين. الطريقة الذكية لتوريد قطع غيار المصاعد والكبائن والمشاريع في مصر.";

  return {
    metadataBase: new URL(SITE_URL),
    title: {
      default: title,
      // Per-page titles render as "<page> | <brand>".
      template: `%s | ${isEn ? SITE_NAME_EN : SITE_NAME_AR}`,
    },
    description,
    applicationName: isEn ? SITE_NAME_EN : SITE_NAME_AR,
    openGraph: {
      type: "website",
      siteName: isEn ? SITE_NAME_EN : SITE_NAME_AR,
      locale: isEn ? "en_US" : "ar_EG",
      title,
      description,
      url: SITE_URL,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
    robots: {
      index: true,
      follow: true,
      googleBot: { index: true, follow: true, "max-image-preview": "large" },
    },
  };
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const locale = await getServerLocale();

  return (
    <html
      lang={locale}
      dir={locale === "en" ? "ltr" : "rtl"}
      data-scroll-behavior="smooth"
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{var raw=localStorage.getItem('montra-theme');if(!raw)return;var dark=raw==='dark';try{var p=JSON.parse(raw);dark=!!(p&&p.state&&p.state.theme==='dark');}catch(e){}if(dark)document.documentElement.classList.add('dark');}catch(e){}})();",
          }}
        />
      </head>
      <body className={`${tajawal.variable} ${inter.variable} ${tajawal.className}`}>
        <SiteJsonLd />
        <AppProvider>
          <NotificationAlerts />
          <div className="flex min-h-screen flex-col">
            <Header />
            <main className="flex-1 overflow-x-clip">
              {children}
            </main>
            <Footer />
          </div>
          <Toaster position="top-right" richColors />
          <ChatWidget />
        </AppProvider>
      </body>
    </html>
  );
}
