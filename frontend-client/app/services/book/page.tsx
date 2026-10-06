import { Suspense } from "react";
import type { Metadata } from "next";
import { BookServiceContent } from "./BookServiceContent";

// A transactional wizard, not a landing page — kept out of search results
// like /checkout.
export const metadata: Metadata = {
  title: "احجز معاينة أسانسير | Montra",
  description: "احجز معاينة هندسية لتركيب أسانسير جديد أو صيانة دورية أو إصلاح عطل.",
  robots: { index: false, follow: false },
};

export default function BookServicePage() {
  // BookServiceContent reads `?type=` via useSearchParams, which Next.js
  // requires a Suspense boundary for during static generation.
  return (
    <Suspense fallback={null}>
      <BookServiceContent />
    </Suspense>
  );
}
