import type { Metadata } from "next";
import { ProviderTendersClient } from "./ProviderTendersClient";

export const metadata: Metadata = {
  title: "المناقصات — مونترا للشركات",
  robots: { index: false, follow: false },
};

export default function ProviderTendersPage() {
  return <ProviderTendersClient />;
}
