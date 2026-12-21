import type { Metadata } from "next";
import { AnswersClient } from "./AnswersClient";

export const metadata: Metadata = {
  title: "بانتظار إجابتك",
  robots: { index: false, follow: false },
};

export default function AnswersPage() {
  return <AnswersClient />;
}
