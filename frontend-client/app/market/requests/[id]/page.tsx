import type { Metadata } from "next";
import { RequestDetailClient } from "./RequestDetailClient";

export const metadata: Metadata = {
  title: "عروض الأسعار على طلبك — مونترا",
  robots: { index: false, follow: false },
};

export default function PartRequestPage() {
  return <RequestDetailClient />;
}
