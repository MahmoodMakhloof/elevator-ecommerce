import type { Metadata } from "next";
import { ServiceJsonLd } from "@/components/services/ServiceJsonLd";
import { InstallationContent } from "./InstallationContent";

export const metadata: Metadata = {
  title: "تركيب أسانسير جديد بمعاينة هندسية أولاً | Montra",
  description:
    "احجز معاينة هندسية لتركيب أسانسير جديد: مهندس يزور موقعك ويقيس البئر، تقرير فني وعرض سعر أونلاين برسوم المعاينة مخصومة، ثم توريد وتركيب وتشغيل بضمان.",
  alternates: { canonical: "https://montralift.com/services/installation" },
};

export default function InstallationPage() {
  return (
    <>
      <ServiceJsonLd types={["NEW_INSTALLATION"]} path="/services/installation" />
      <InstallationContent />
    </>
  );
}
