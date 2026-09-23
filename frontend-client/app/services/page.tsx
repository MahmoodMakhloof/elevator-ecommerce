import type { Metadata } from "next";
import { ServiceJsonLd } from "@/components/services/ServiceJsonLd";
import { ServicesContent } from "./ServicesContent";

export const metadata: Metadata = {
  title: "توريد وتركيب وصيانة الأسانسيرات — كل الخدمات في مكان واحد | Montra",
  description:
    "منصة مونترا لخدمات الأسانسير: توريد قطع الغيار، تركيب أسانسير جديد بمعاينة هندسية، وعقود صيانة دورية وإصلاح أعطال — بضمان ومتابعة من الأول للتسليم.",
  alternates: { canonical: "https://montralift.com/services" },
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
