import type { Metadata } from "next";
import { ContractDetailClient } from "./ContractDetailClient";

export const metadata: Metadata = {
  title: "عقد الصيانة",
  robots: { index: false, follow: false },
};

export default function ContractDetailPage() {
  return <ContractDetailClient />;
}
