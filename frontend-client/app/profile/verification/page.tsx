import type { Metadata } from "next";
import { VerificationClient } from "./VerificationClient";

export const metadata: Metadata = {
  title: "توثيق الفنيين والشركات",
  robots: { index: false, follow: false },
};

export default function VerificationPage() {
  return <VerificationClient />;
}
