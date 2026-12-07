import type { Metadata } from "next";
import PrintClient from "./PrintClient";

export const metadata: Metadata = {
  title: "ملف مواصفات الكابينة — استوديو مونترا",
  // A customer's own printout: nothing here for search engines.
  robots: { index: false, follow: false },
};

export default function Page() {
  return <PrintClient />;
}
