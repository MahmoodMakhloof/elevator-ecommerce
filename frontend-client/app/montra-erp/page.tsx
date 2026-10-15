import type { Metadata } from "next";
import { MontraErpContent } from "./MontraErpContent";

const URL = "https://montralift.com/montra-erp";
const TITLE = "Montra ERP — برنامج إدارة شركات صيانة المصاعد والفنيين | Montra";
const DESCRIPTION =
  "برنامج مونترا لإدارة شركات الصيانة: سجّل الأعطال والزيارات الدورية، وأسندها إلى أقرب فني، وتابعها على الخريطة، واستلم تقريرًا بالصور والقطع والتكلفة. تطبيق للفنيين يعمل دون إنترنت. جرّبه مجانًا لمدة ١٤ يومًا.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords: [
    "برنامج صيانة المصاعد",
    "برنامج إدارة الصيانة",
    "برنامج إدارة الفنيين",
    "تطبيق فنيي الصيانة",
    "عقود صيانة المصاعد",
    "Montra ERP",
    "elevator maintenance software",
    "field service management Egypt",
  ],
  alternates: { canonical: URL },
  openGraph: {
    type: "website",
    url: URL,
    title: TITLE,
    description: DESCRIPTION,
    siteName: "Montra",
    locale: "ar_EG",
    images: [{ url: "https://erp.montralift.com/ar/opengraph-image", width: 1200, height: 630, alt: "Montra ERP" }],
  },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Montra ERP",
  url: "https://erp.montralift.com",
  sameAs: [URL],
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web, Android, iOS",
  description: DESCRIPTION,
  inLanguage: ["ar", "en"],
  publisher: { "@type": "Organization", name: "Montra", url: "https://montralift.com" },
  offers: { "@type": "Offer", price: "6000", priceCurrency: "EGP", description: "باقات تبدأ من 6,000 ج.م شهريًا، وعقود مخصصة للمؤسسات، مع تجربة مجانية لمدة ١٤ يومًا" },
};

export default function MontraErpPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <MontraErpContent />
    </>
  );
}
