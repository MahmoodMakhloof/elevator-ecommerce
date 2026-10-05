import type { Metadata } from "next";
import { HelpContent } from "./HelpContent";

export const metadata: Metadata = {
  title: "مركز المساعدة",
  description: "إجابات أسئلة الطلب والدفع والشحن والضمان والمرتجعات، وطرق التواصل مع مونترا.",
  alternates: { canonical: "/help" },
};

export default function HelpPage() {
  return <HelpContent />;
}
