import type { Metadata } from "next";
import { ServiceJsonLd } from "@/components/services/ServiceJsonLd";
import { ServicesContent } from "./ServicesContent";
import { SITE_URL } from "@/lib/seo/site";

export const metadata: Metadata = {
  title: "قطع غيار وتركيب وصيانة الأسانسيرات — عروض من جهات موثّقة | Montra",
  description:
    "سوق مونترا لخدمات الأسانسير: قطع غيار، وتركيب أسانسير جديد، وصيانة مصاعد وإصلاح أعطال، بعروض من تجار وفنيين وشركات موثّقين تقارن بينها وتتعامل معها مباشرة.",
  alternates: { canonical: `${SITE_URL}/services` },
};

export default function ServicesHubPage() {
  return (
    <>
      <ServiceJsonLd
        types={["NEW_INSTALLATION", "REPAIR", "MAINTENANCE_CONTRACT", "MODERNIZATION"]}
        path="/services"
      />
      <ServicesContent />
    </>
  );
}
