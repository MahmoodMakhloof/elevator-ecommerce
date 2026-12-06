import type { Metadata } from "next";
import { Suspense } from "react";
import MaterialLabClient from "./MaterialLabClient";

export const metadata: Metadata = {
  title: "مختبر الخامات — استوديو مونترا",
  // An admin preview tool: nothing here for search engines.
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <Suspense>
      <MaterialLabClient />
    </Suspense>
  );
}
