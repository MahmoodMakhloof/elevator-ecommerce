import type { Metadata } from "next";
import { UsedContacts } from "@/components/used/UsedLists";

export const metadata: Metadata = { title: "بائعون تواصلت معهم", robots: { index: false, follow: false } };

export default function Page() {
  return <UsedContacts />;
}
