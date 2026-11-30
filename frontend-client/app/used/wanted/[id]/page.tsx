import type { Metadata } from "next";
import { UsedWantedDetail } from "@/components/used/UsedWanted";

export const metadata: Metadata = { title: "مطلوب — سوق المستعمل | مونترا", robots: { index: false, follow: false } };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <UsedWantedDetail id={id} />;
}
