import type { Metadata } from "next";
import { ProviderWorksClient } from "./ProviderWorksClient";

export const metadata: Metadata = {
  title: "أعمال سابقة",
  robots: { index: false, follow: false },
};

export default function ProviderWorksPage() {
  return <ProviderWorksClient />;
}
