import type { Metadata } from "next";
import { MyRequestsClient } from "./MyRequestsClient";

export const metadata: Metadata = {
  title: "طلبات القطع وعروضها — مونترا",
  robots: { index: false, follow: false },
};

export default function MyPartRequestsPage() {
  return <MyRequestsClient />;
}
