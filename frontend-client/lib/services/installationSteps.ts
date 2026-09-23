import { CalendarCheck, Ruler, FileCheck2, Truck } from "lucide-react";
import type { ServiceStep } from "@/components/services/ServiceSteps";

/**
 * The four-step new-installation journey (book & pay → survey → quote →
 * supply/install/handover). Shared between the installation service page
 * (`app/services/installation/InstallationContent.tsx`) and the home page's
 * `InstallationSection` so the copy can't drift between the two places it's
 * shown. `L` is the caller's own `(ar, en) => string` locale picker.
 */
export function getInstallationSteps(L: (ar: string, en: string) => string): ServiceStep[] {
  return [
    {
      icon: CalendarCheck,
      title: L("احجز المعاينة وادفع رسومها", "Book the survey and pay its fee"),
      body: L(
        "تحدد نوع الخدمة وتدفع رسوم المعاينة أونلاين.",
        "Choose the service type and pay the inspection fee online."
      ),
    },
    {
      icon: Ruler,
      title: L("مهندس يزور الموقع ويقيس البئر", "An engineer visits and measures the shaft"),
      body: L(
        "زيارة ميدانية لأخذ كل المقاسات والمتطلبات الفنية.",
        "An on-site visit to take every measurement and technical requirement."
      ),
    },
    {
      icon: FileCheck2,
      title: L("تقرير فني وعرض سعر أونلاين", "A technical report and an online quote"),
      body: L(
        "تقرير مفصّل وعرض سعر — رسوم المعاينة مخصومة منه.",
        "A detailed report and a quote — with the inspection fee deducted from it."
      ),
    },
    {
      icon: Truck,
      title: L("توريد وتركيب وتشغيل وتسليم بضمان", "Supply, install, commission and hand over — under warranty"),
      body: L(
        "من التوريد لحد التشغيل والتسليم، بضمان مكتوب.",
        "From supply through to commissioning and handover, under a written warranty."
      ),
    },
  ];
}
