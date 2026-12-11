import type { Metadata } from "next";
import { ServiceJsonLd } from "@/components/services/ServiceJsonLd";
import { MaintenanceContent } from "./MaintenanceContent";
import { SITE_URL } from "@/lib/seo/site";

export const metadata: Metadata = {
  title: "صيانة مصاعد وإصلاح أعطال الأسانسير — عروض من شركات موثّقة | Montra",
  description:
    "صيانة مصاعد وإصلاح أعطال الأسانسير وعقود صيانة دورية وتحديث الأسانسيرات القديمة: اطلب مرة واحدة واستقبل عروضًا من فنيين وشركات صيانة موثّقين، وقارن الأسعار والتقييمات.",
  alternates: { canonical: `${SITE_URL}/services/maintenance` },
};

export default function MaintenancePage() {
  return (
    <>
      <ServiceJsonLd
        types={["REPAIR", "MAINTENANCE_CONTRACT", "MODERNIZATION"]}
        path="/services/maintenance"
      />
      <MaintenanceContent />
    </>
  );
}
