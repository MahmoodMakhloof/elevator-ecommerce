import type { Metadata } from "next";
import { RateClient } from "./RateClient";

export const metadata: Metadata = {
  title: "قيّم التاجر — مونترا",
  robots: { index: false, follow: false },
};

export default function RateOfferPage() {
  return <RateClient />;
}
