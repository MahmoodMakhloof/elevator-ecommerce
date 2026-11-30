import { Suspense } from "react";
import type { Metadata } from "next";
import { JobDetailClient } from "./JobDetailClient";

export const metadata: Metadata = {
  title: "عروض الفنيين على طلبك — مونترا",
  robots: { index: false, follow: false },
};

export default function JobDetailPage() {
  // useSearchParams (?rate=) needs a Suspense boundary.
  return (
    <Suspense>
      <JobDetailClient />
    </Suspense>
  );
}
