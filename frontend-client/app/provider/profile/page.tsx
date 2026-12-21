import type { Metadata } from "next";
import { ProviderProfileFormClient } from "./ProviderProfileFormClient";

export const metadata: Metadata = {
  title: "ملف مقدّم الخدمة",
  robots: { index: false, follow: false },
};

export default function ProviderProfileFormPage() {
  return <ProviderProfileFormClient />;
}
