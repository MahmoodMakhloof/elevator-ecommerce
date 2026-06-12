import type { Metadata } from "next";
import { WarrantyContent } from "./WarrantyContent";

export const metadata: Metadata = {
  title: "ضمان مونترا — Montra Guarantee | Montra Marketplace",
  description:
    "ضمان مونترا يحمي مشترياتك من خلال المنصّة: إرجاع واستبدال خلال ١٤ يوم، ضمان الأصالة من موردين معتمدين، ووساطة كاملة في أي نزاع.",
};

export default function WarrantyPage() {
  return <WarrantyContent />;
}
