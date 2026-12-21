import type { Metadata } from "next";
import { ProviderSubscriptionClient } from "./ProviderSubscriptionClient";

export const metadata: Metadata = {
  title: "اشتراك مقدّم الخدمة",
  robots: { index: false, follow: false },
};

export default function ProviderSubscriptionPage() {
  return <ProviderSubscriptionClient />;
}
