import type { Metadata } from "next";
import { UsedListingForm } from "@/components/used/UsedListingForm";

export const metadata: Metadata = { title: "إعلان جديد — سوق المستعمل | مونترا", robots: { index: false, follow: false } };

export default async function Page({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id } = await searchParams;
  return <UsedListingForm editId={typeof id === "string" ? id : null} />;
}
