import type { Metadata } from "next";
import { BatchDetailClient } from "./BatchDetailClient";

export const metadata: Metadata = {
  title: "طلب عرض سعر بعدة قطع — مونترا",
  robots: { index: false, follow: false },
};

export default function RequestBatchPage() {
  return <BatchDetailClient />;
}
