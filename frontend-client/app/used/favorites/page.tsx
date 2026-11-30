import type { Metadata } from "next";
import { UsedFavorites } from "@/components/used/UsedLists";

export const metadata: Metadata = { title: "الإعلانات المحفوظة — مونترا", robots: { index: false, follow: false } };

export default function Page() {
  return <UsedFavorites />;
}
