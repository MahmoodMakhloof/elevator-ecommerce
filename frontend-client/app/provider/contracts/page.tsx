import { Suspense } from "react";
import type { Metadata } from "next";
import { ProviderContractsClient } from "./ProviderContractsClient";

export const metadata: Metadata = {
  title: "عقود الصيانة — لوحة مقدّم الخدمة — مونترا",
  robots: { index: false, follow: false },
};

export default function ProviderContractsPage() {
  // ?jobId= (from a job I was contacted on) opens the proposal form pre-filled.
  return (
    <Suspense>
      <ProviderContractsClient />
    </Suspense>
  );
}
