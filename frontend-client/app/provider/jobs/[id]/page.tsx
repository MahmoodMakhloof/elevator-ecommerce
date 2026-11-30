import type { Metadata } from "next";
import { ProviderJobClient } from "./ProviderJobClient";

export const metadata: Metadata = {
  title: "طلب فني — لوحة مقدّم الخدمة — مونترا",
  robots: { index: false, follow: false },
};

export default function ProviderJobPage() {
  return <ProviderJobClient />;
}
