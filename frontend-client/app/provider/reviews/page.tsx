import type { Metadata } from "next";
import { ProviderReviewsClient } from "./ProviderReviewsClient";

export const metadata: Metadata = {
  title: "تقييماتي — مونترا",
  robots: { index: false, follow: false },
};

export default function ProviderReviewsPage() {
  return <ProviderReviewsClient />;
}
