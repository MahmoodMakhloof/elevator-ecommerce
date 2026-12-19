import type { Metadata } from "next";
import { NeedWizard } from "@/components/needs/NeedWizard";

export const metadata: Metadata = {
  title: "ماذا تحتاج؟ — مونترا",
  description: "قطعة غيار أو فني أو مشروع كامل: أجب عن سؤال أو سؤالين، وسنوجّهك إلى الخدمة المناسبة.",
};

export default function NeedPage() {
  return <NeedWizard />;
}
