import type { Metadata } from "next";
import { QuotesClient } from "./QuotesClient";

export const metadata: Metadata = {
  title: "طلبات عرض السعر — مونترا",
  robots: { index: false, follow: false },
};

export default function QuotesPage() {
  return <QuotesClient />;
}
