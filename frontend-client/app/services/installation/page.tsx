import type { Metadata } from "next";
import { ServiceJsonLd } from "@/components/services/ServiceJsonLd";
import { InstallationContent } from "./InstallationContent";
import { PRICE_SCENARIOS, scenarioPath } from "@/content/calculator";
import { SITE_URL } from "@/lib/seo/site";

export function generateMetadata(): Metadata {
  const year = new Date().getFullYear();
  // Search-shaped: "تركيب اسانسير" and "تكلفة تركيب اسانسير" are what people
  // type; the old title led with "معاينة هندسية", which nobody searches.
  const title = `تركيب أسانسير في مصر ${year} — التكلفة والخطوات | مونترا`;
  const description =
    "تركيب أسانسير جديد بالتوريد والتشغيل: اعرف تكلفة تركيب الأسانسير حسب عدد الأدوار، واطلب عروضًا مكتوبة من شركات تركيب موثّقة وقارن الأسعار والضمان والتقييمات.";
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: `${SITE_URL}/services/installation` },
    openGraph: { type: "website", title, description, url: `${SITE_URL}/services/installation`, locale: "ar_EG" },
  };
}

export default function InstallationPage() {
  return (
    <>
      <ServiceJsonLd types={["NEW_INSTALLATION"]} path="/services/installation" />
      <InstallationContent
        costLinks={PRICE_SCENARIOS.filter((s) => s.preset.mode === "elevator").map((s) => ({
          href: scenarioPath(s.slug),
          label: s.breadcrumbAr,
        }))}
      />
    </>
  );
}
