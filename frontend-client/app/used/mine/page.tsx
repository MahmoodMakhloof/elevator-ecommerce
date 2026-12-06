import type { Metadata } from "next";
import { UsedMine } from "@/components/used/UsedLists";
import { Suspense } from "react";

export const metadata: Metadata = { title: "إعلاناتي — سوق المستعمل — مونترا", robots: { index: false, follow: false } };

export default function Page() {
  return (
    <Suspense>
      <UsedMine />
    </Suspense>
  );
}
