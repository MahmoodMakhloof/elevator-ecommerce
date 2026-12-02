import type { Metadata } from "next";
import { MyJobsClient } from "./MyJobsClient";

export const metadata: Metadata = {
  title: "طلبات الفنيين — مونترا",
  robots: { index: false, follow: false },
};

export default function MyJobsPage() {
  return <MyJobsClient />;
}
