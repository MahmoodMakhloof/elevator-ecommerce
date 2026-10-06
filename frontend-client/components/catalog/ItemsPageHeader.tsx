"use client";

import { PageHeader } from "@/components/ui/page-header";
import { useI18n } from "@/lib/i18n";

/**
 * Visible title block of /items. The server HTML (and so crawlers) always get
 * the Arabic `titleAr` as the page's one <h1>; a saved English preference
 * switches it after mount, like the rest of the UI.
 */
export function ItemsPageHeader({ titleAr }: { titleAr: string }) {
  const { locale } = useI18n();
  const isAr = locale === "ar";
  return (
    <PageHeader
      title={isAr ? titleAr : "Elevator spare parts"}
      description={
        isAr
          ? "كل قطع غيار المصاعد في مكان واحد: محركات، أبواب، لوحات تحكم وكابلات — بأسعار واضحة، قطع مضمونة، وشحن لكل المحافظات."
          : "Every elevator spare part in one place: motors, doors, control panels and cables — clear prices, guaranteed parts and delivery to every governorate."
      }
    />
  );
}
