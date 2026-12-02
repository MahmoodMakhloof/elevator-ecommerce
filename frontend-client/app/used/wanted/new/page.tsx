import type { Metadata } from "next";
import { UsedWantedForm } from "@/components/used/UsedWanted";

export const metadata: Metadata = { title: "إعلان مطلوب — مونترا", robots: { index: false, follow: false } };

export default function Page() {
  return <UsedWantedForm />;
}
