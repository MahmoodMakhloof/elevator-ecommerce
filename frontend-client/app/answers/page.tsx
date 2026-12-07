import type { Metadata } from "next";
import { AnswersClient } from "./AnswersClient";

export const metadata: Metadata = {
  title: "بانتظار إجابتك — مونترا",
  robots: { index: false, follow: false },
};

export default function AnswersPage() {
  return <AnswersClient />;
}
