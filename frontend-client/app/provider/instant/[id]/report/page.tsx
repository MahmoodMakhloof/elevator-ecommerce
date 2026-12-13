import type { Metadata } from "next";
import { InstantReportClient } from "./InstantReportClient";

export const metadata: Metadata = {
  title: "تقرير الزيارة — لوحة مقدّم الخدمة — مونترا",
  robots: { index: false, follow: false },
};

export default function ProviderInstantReportPage() {
  return <InstantReportClient />;
}
