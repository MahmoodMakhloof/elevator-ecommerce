import type { Metadata } from "next";
import { TendersListClient } from "./TendersListClient";

export const metadata: Metadata = {
  title: "مناقصاتي — مونترا",
  robots: { index: false, follow: false },
};

export default function MyTendersPage() {
  return <TendersListClient />;
}
