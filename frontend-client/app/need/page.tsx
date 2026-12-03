import type { Metadata } from "next";
import { NeedWizard } from "@/components/needs/NeedWizard";

export const metadata: Metadata = {
  title: "محتاج إيه؟ — مونترا",
  description: "قطعة غيار أو فني أو مشروع كامل: جاوب على سؤالين ونوصّلك للخدمة المناسبة.",
};

export default function NeedPage() {
  return <NeedWizard />;
}
