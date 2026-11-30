import type { Metadata } from "next";
import { TenderDetailClient } from "./TenderDetailClient";

export const metadata: Metadata = {
  title: "مناقصة — مونترا",
  robots: { index: false, follow: false },
};

export default function TenderPage() {
  return <TenderDetailClient />;
}
