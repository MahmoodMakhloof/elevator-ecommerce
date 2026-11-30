import type { Metadata } from "next";
import { ProviderTenderClient } from "./ProviderTenderClient";

export const metadata: Metadata = {
  title: "مناقصة — مونترا للشركات",
  robots: { index: false, follow: false },
};

export default function ProviderTenderPage() {
  return <ProviderTenderClient />;
}
