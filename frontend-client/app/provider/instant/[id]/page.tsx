import type { Metadata } from "next";
import { InstantJobClient } from "./InstantJobClient";

export const metadata: Metadata = {
  title: "طلب فوري — لوحة مقدّم الخدمة — مونترا",
  robots: { index: false, follow: false },
};

export default function ProviderInstantJobPage() {
  return <InstantJobClient />;
}
