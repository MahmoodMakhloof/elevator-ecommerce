import type { Metadata } from "next";
import { ServiceJsonLd } from "@/components/services/ServiceJsonLd";
import { MaintenanceContent } from "./MaintenanceContent";

export const metadata: Metadata = {
  title: "صيانة وإصلاح الأسانسيرات — عقود دورية وإصلاح أعطال | Montra",
  description:
    "إصلاح أعطال الأسانسير، عقود صيانة دورية، وتحديث الأسانسيرات القديمة — مهندس يعاين أولاً ثم تستلم عرض السعر. خط ساخن للأعطال الطارئة على مدار الساعة.",
  alternates: { canonical: "https://montralift.com/services/maintenance" },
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
