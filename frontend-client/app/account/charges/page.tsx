import type { Metadata } from "next";
import { ChargesClient } from "./ChargesClient";

export const metadata: Metadata = {
  title: { absolute: "فواتير مونترا" },
  robots: { index: false, follow: false },
};

export default function ChargesPage() {
  return <ChargesClient />;
}
