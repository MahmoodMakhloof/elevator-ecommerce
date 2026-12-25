import type { Metadata } from "next";
import { SITE_URL } from "@/lib/seo/site";
import { WarrantyContent } from "./WarrantyContent";

export const metadata: Metadata = {
  title: { absolute: "ضمان مونترا: الإرجاع والاستبدال وضمان الأصالة | مونترا" },
  alternates: { canonical: `${SITE_URL}/warranty` },
  description:
    "ضمان مونترا يحمي طلبات المتجر والكبائن: إرجاع واستبدال خلال 14 يومًا، ضمان الأصالة، ومتابعة أي مشكلة. الصفقات المباشرة مع التجار والفنيين بين الطرفين.",
};

export default function WarrantyPage() {
  return <WarrantyContent />;
}
