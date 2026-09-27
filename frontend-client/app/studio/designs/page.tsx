import type { Metadata } from "next";
import DesignsClient from "./DesignsClient";

export const metadata: Metadata = {
  title: "My cabin designs — Montra Studio",
  // A signed-in customer's own list: nothing here for search engines.
  robots: { index: false, follow: false },
};

export default function Page() {
  return <DesignsClient />;
}
