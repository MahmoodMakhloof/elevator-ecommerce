import type { Metadata } from "next";
import DesignsClient from "./DesignsClient";

export const metadata: Metadata = {
  title: "تصميماتي — استوديو مونترا",
  // A signed-in customer's own list: nothing here for search engines.
  robots: { index: false, follow: false },
};

export default function Page() {
  return <DesignsClient />;
}
