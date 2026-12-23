import type { Metadata } from "next";
import { WarrantyContent } from "./WarrantyContent";

export const metadata: Metadata = {
  title: "ضمان مونترا — Montra Guarantee | Montra Marketplace",
  description:
    "ضمان مونترا يحمي طلبات المتجر والكبائن: إرجاع واستبدال خلال 14 يومًا، ضمان الأصالة، ومتابعة أي مشكلة. الصفقات المباشرة مع التجار والفنيين بين الطرفين.",
};

export default function WarrantyPage() {
  return <WarrantyContent />;
}
