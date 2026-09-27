import type { Metadata } from "next";
import PrintClient from "./PrintClient";

export const metadata: Metadata = {
  title: "Cabin specification sheet — Montra Studio",
  // A customer's own printout: nothing here for search engines.
  robots: { index: false, follow: false },
};

export default function Page() {
  return <PrintClient />;
}
