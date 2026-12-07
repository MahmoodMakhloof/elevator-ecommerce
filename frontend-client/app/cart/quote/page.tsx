import type { Metadata } from "next";
import { BatchQuoteClient } from "@/components/quote/BatchQuoteClient";

export const metadata: Metadata = {
  title: "طلب عرض سعر — مونترا",
  robots: { index: false, follow: false },
};

/** The cart's section B sent as one batch quote request (v11). */
export default function CartQuotePage() {
  return <BatchQuoteClient />;
}
