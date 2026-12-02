import type { Metadata } from "next";
import { UsedMine } from "@/components/used/UsedLists";

export const metadata: Metadata = { title: "إعلاناتي في سوق المستعمل — مونترا", robots: { index: false, follow: false } };

export default function Page() {
  return <UsedMine />;
}
