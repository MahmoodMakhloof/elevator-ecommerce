import type { Metadata } from "next";
import { ProviderEarningsClient } from "./ProviderEarningsClient";

export const metadata: Metadata = {
  title: "أرباحي — مونترا",
  robots: { index: false, follow: false },
};

export default function ProviderEarningsPage() {
  return <ProviderEarningsClient />;
}
