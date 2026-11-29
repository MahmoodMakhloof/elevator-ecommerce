import type { Metadata } from "next";
import { VerificationClient } from "./VerificationClient";

export const metadata: Metadata = {
  title: "توثيق الفنيين والشركات — مونترا",
  robots: { index: false, follow: false },
};

export default function VerificationPage() {
  return <VerificationClient />;
}
