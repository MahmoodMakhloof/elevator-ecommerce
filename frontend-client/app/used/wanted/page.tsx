import type { Metadata } from "next";
import { UsedWantedList } from "@/components/used/UsedWanted";
import { Suspense } from "react";

export const metadata: Metadata = { title: "مطلوب — سوق المستعمل — مونترا", robots: { index: false, follow: false } };

export default function Page() {
  return (
    <Suspense>
      <UsedWantedList />
    </Suspense>
  );
}
