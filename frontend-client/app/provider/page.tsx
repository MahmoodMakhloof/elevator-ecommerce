import type { Metadata } from "next";
import { ProviderDashboardClient } from "./ProviderDashboardClient";

export const metadata: Metadata = {
  title: "لوحة مقدّم الخدمة",
  robots: { index: false, follow: false },
};

export default function ProviderDashboardPage() {
  return <ProviderDashboardClient />;
}
