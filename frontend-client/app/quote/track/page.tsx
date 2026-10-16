import type { Metadata } from "next";
import { Suspense } from "react";
import { QuoteTrackClient } from "./QuoteTrackClient";

export const metadata: Metadata = {
  title: "طلب عرض السعر — مونترا",
  // A customer's private request: never indexed.
  robots: { index: false, follow: false },
};

export default function QuoteTrackPage() {
  return (
    <div className="container px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
      <Suspense fallback={null}>
        <QuoteTrackClient />
      </Suspense>
    </div>
  );
}
