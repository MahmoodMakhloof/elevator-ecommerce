import type { Metadata } from "next";
import { tajawal, inter } from "@/lib/fonts"; // افتراض أنك تستخدم هذه الخطوط
import "./globals.css";
import { AppProvider } from "@/components/providers/app-provider";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";

// 🛠️ تم تحديث Metadata لتكون مثالية للـ SEO العربي

export const metadata: Metadata = {
  metadataBase: new URL("https://montralifts.com"),

  // 🚀 عناوين ووصف عربي محسن
  title:
    "أفضل حلول المصاعد في مصر | لتوريد وتركيب وصيانة المصاعد والسلالم المتحركة",
  description:
    "احصل على أفضل حلول المصاعد بأعلى معايير الأمان والكفاءة. مصاعد مونترا تقدم لك الجودة والسعر المناسب. تواصل معنا الآن لخدمات التركيب والصيانة وتوريد قطع الغيار.",

  // 🚀 كلمات مفتاحية عربية وموجهة
  keywords: [
    "مصاعد في مصر",
    "توريد مصاعد",
    "تركيب مصاعد",
    "صيانة مصاعد",
    "قطع غيار مصاعد",
    "سلالم متحركة",
    "أفضل شركات المصاعد",
    "مونترا للمصاعد",
  ],

  authors: [{ name: "MontraLifts", url: "https://montralifts.com" }],
  creator: "MontraLifts",
  publisher: "MontraLifts",
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },

  // 🚀 OpenGraph معرب
  openGraph: {
    type: "website",
    locale: "ar_AR",
    url: "https://montralifts.com",
    siteName: "مصاعد مونترا",
    title:
      "أفضل حلول المصاعد في مصر | لتوريد وتركيب وصيانة المصاعد والسلالم المتحركة",
    description:
      "احصل على أفضل حلول المصاعد بأعلى معايير الأمان والكفاءة. مصاعد مونترا تقدم لك الجودة والسعر المناسب. تواصل معنا الآن لخدمات التركيب والصيانة وتوريد قطع الغيار.",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "مصاعد مونترا - حلول المصاعد وقطع الغيار", // تعريب النص البديل
        type: "image/png",
      },
    ],
  },

  // 🚀 Twitter Card معرب
  twitter: {
    card: "summary_large_image",
    title: "مصاعد مونترا - توريد و صيانة وقطع غيار المصاعد",
    description:
      "أعلى جودة لقطع غيار المصاعد، خدمات صيانة احترافية، واستشارات الخبراء في مصر.",
    images: ["/twitter-image.png"],
  },

  alternates: {
    canonical: "https://montralifts.com",
  },
  formatDetection: {
    email: false,
    telephone: false,
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="ar"
      dir="rtl"
      suppressHydrationWarning
      className={`${tajawal.variable} ${inter.variable}`}
      style={{ backgroundColor: "#09090b", color: "#e5e7eb" }}
    >
      <head>
        <meta charSet="utf-8" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, maximum-scale=5"
        />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta
          name="apple-mobile-web-app-status-bar-style"
          content="black-translucent"
        />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link
          rel="icon"
          type="image/png"
          sizes="32x32"
          href="/favicon-32x32.png"
        />
        <link
          rel="icon"
          type="image/png"
          sizes="16x16"
          href="/favicon-16x16.png"
        />
        <link rel="manifest" href="/site.webmanifest" />

        {/* 🛠️ الكانونيكال يجب أن يُحدد في كل صفحة إذا كانت تدعم اللغات */}
        <link rel="canonical" href="https://montralifts.com" />

        {/* 🚀 Schema.org Organization - تم تعريب الوصف وجهات الاتصال */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "Organization",
              name: "MontraLifts",
              url: "https://montralifts.com",
              logo: "https://montralifts.com/logo.png",
              // 🛠️ وصف معرّب
              description:
                "توريد وتركيب وصيانة قطع غيار المصاعد والسلالم المتحركة بأعلى معايير الجودة",
              sameAs: [
                "https://www.facebook.com/montralifts",
                "https://www.linkedin.com/company/montralifts",
              ],
              contactPoint: {
                "@type": "ContactPoint",
                contactType: "Customer Service",
                telephone: "+20-XXX-XXX-XXXX",
                email: "info@montralifts.com",
              },
            }),
          }}
        />
      </head>

      {/* 🛠️ تأكد من أن الـ body يستخدم الخط العربي (Tajawal) إذا كان هو الخط الأساسي للمحتوى */}
      <body
        className={`${tajawal.className} bg-darker-bg`}
        style={{ backgroundColor: "#09090b", color: "#e5e7eb" }}
      >
        <AppProvider>
          <div className="flex min-h-screen flex-col">
            <Header />
            <main className="flex-1">{children}</main>
            <Footer />
          </div>
        </AppProvider>
      </body>
    </html>
  );
}
