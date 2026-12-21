import type { Metadata } from "next";
import { ContractsClient } from "./ContractsClient";

export const metadata: Metadata = {
  title: "عقودي — عقود الصيانة",
  robots: { index: false, follow: false },
};

export default function ContractsPage() {
  return <ContractsClient />;
}
