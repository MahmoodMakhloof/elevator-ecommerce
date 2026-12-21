import type { Metadata } from "next";
import { ProviderEarningsClient } from "./ProviderEarningsClient";

export const metadata: Metadata = {
  title: "أرباحي",
  robots: { index: false, follow: false },
};

export default function ProviderEarningsPage() {
  return <ProviderEarningsClient />;
}
