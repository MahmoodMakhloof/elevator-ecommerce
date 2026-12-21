import type { Metadata } from "next";
import { ProviderContractClient } from "./ProviderContractClient";

export const metadata: Metadata = {
  title: "عقد صيانة — لوحة مقدّم الخدمة",
  robots: { index: false, follow: false },
};

export default function ProviderContractPage() {
  return <ProviderContractClient />;
}
