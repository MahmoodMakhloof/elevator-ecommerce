import type { Metadata } from "next";
import { LinkedAppsClient } from "./LinkedAppsClient";

export const metadata: Metadata = {
  title: "التطبيقات المرتبطة",
  robots: { index: false, follow: false },
};

export default function LinkedAppsPage() {
  return <LinkedAppsClient />;
}
