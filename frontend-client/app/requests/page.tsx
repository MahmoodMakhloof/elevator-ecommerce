import type { Metadata } from "next";
import { RequestsHubClient } from "./RequestsHubClient";

export const metadata: Metadata = {
  title: "طلباتي",
  robots: { index: false, follow: false },
};

export default function RequestsHubPage() {
  return <RequestsHubClient />;
}
