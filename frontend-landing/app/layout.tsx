import type { Metadata } from "next";
import { tajawal, inter } from "@/lib/fonts"; // افتراض أنك تستخدم هذه الخطوط
import "./globals.css";
import { AppProvider } from "@/components/providers/app-provider";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { getCompanySettingsByKeys } from "@/lib/api";

const DEFAULT_TITLE =
  "أفضل حلول المصاعد في مصر | لتوريد وتركيب وصيانة المصاعد والسلالم المتحركة";
const DEFAULT_DESCRIPTION =
  "احصل على أفضل حلول المصاعد بأعلى معايير الأمان والكفاءة. مصاعد مونترا تقدم لك الجودة والسعر المناسب. تواصل معنا الآن لخدمات التركيب والصيانة وتوريد قطع الغيار.";
const DEFAULT_NAME = "مصاعد مونترا";
const DEFAULT_LOGO = "https://montralift.com/logo.png";

const normalizeAssetUrl = (url?: string) => {
  if (!url) return DEFAULT_LOGO;
  if (url.startsWith("http")) return url;
  if (url.startsWith("/uploads/")) {
    const apiBase = (
      process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422/api/v1"
    ).replace(/\/api\/v1$/, "");
    return `${apiBase}${url}`;
  }
  if (url.startsWith("/")) {
    return `https://montralift.com${url}`;
  }
  return url;
};

async function loadBrandSettings() {
  try {
    const res = await getCompanySettingsByKeys([
      "site.title",
      "site.description",
      "company.name",
      "company.logo",
      "company.phone",
      "company.email",
    ]);
    const map: Record<string, string> = {};
    res.forEach((s) => {
      map[s.key] = s.value ?? "";
    });

    return {
      title: map["site.title"] || DEFAULT_TITLE,
      description: map["site.description"] || DEFAULT_DESCRIPTION,
      name: map["company.name"] || DEFAULT_NAME,
      logo: normalizeAssetUrl(map["company.logo"] || DEFAULT_LOGO),
      phone: map["company.phone"] || "+20-XXX-XXX-XXXX",
      email: map["company.email"] || "info@montralift.com",
    };
  } catch (error) {
    console.error("Failed to load branding metadata", error);
    return {
      title: DEFAULT_TITLE,
      description: DEFAULT_DESCRIPTION,
      name: DEFAULT_NAME,
      logo: DEFAULT_LOGO,
      phone: "+20-XXX-XXX-XXXX",
      email: "info@montralift.com",
    };
  }
}

export async function generateMetadata(): Promise<Metadata> {
  const { title, description, name, logo } = await loadBrandSettings();

  return {
    metadataBase: new URL("https://montralift.com"),
    title,
    description,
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
    authors: [{ name, url: "https://montralift.com" }],
    creator: name,
    publisher: name,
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
    openGraph: {
      type: "website",
      locale: "ar_AR",
      url: "https://montralift.com",
      siteName: name,
      title,
      description,
      images: [
        {
          url: logo,
          width: 1200,
          height: 630,
          alt: `${name} - حلول المصاعد وقطع الغيار`,
          type: "image/png",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [logo],
    },
    alternates: {
      canonical: "https://montralift.com",
    },
    formatDetection: {
      email: false,
      telephone: false,
    },
  };
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const brand = await loadBrandSettings();

  return (
    <html
      lang="ar"
      dir="rtl"
      suppressHydrationWarning
      className={`${tajawal.variable} ${inter.variable}`}
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{var s=localStorage.getItem('montra-theme');if(s==='dark')document.documentElement.classList.add('dark');}catch(e){}})();",
          }}
        />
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
        <link rel="canonical" href="https://montralift.com" />

        {/* 🚀 Schema.org Organization - تم تعريب الوصف وجهات الاتصال */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "Organization",
              name: brand.name || "MontraLift",
              url: "https://montralift.com",
              logo: brand.logo,
              // 🛠️ وصف معرّب
              description:
                brand.description ||
                "توريد وتركيب وصيانة قطع غيار المصاعد والسلالم المتحركة بأعلى معايير الجودة",
              sameAs: [
                "https://www.facebook.com/montralift",
                "https://www.linkedin.com/company/montralift",
              ],
              contactPoint: {
                "@type": "ContactPoint",
                contactType: "Customer Service",
                telephone: brand.phone,
                email: brand.email,
              },
            }),
          }}
        />
      </head>

      {/* 🛠️ تأكد من أن الـ body يستخدم الخط العربي (Tajawal) إذا كان هو الخط الأساسي للمحتوى */}
      <body className={tajawal.className}>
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
