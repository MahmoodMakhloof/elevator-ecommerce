import type { Metadata } from "next";
import { HowItWorksContent } from "./HowItWorksContent";

export const metadata: Metadata = {
  title: "كيف يعمل مونترا",
  description:
    "إزاي مونترا بتخدمك خطوة بخطوة: تركيب مصعد جديد، صيانة وعقود شهرية، تصميم الكابينة بسعر فوري، وقطع غيار أصلية أونلاين — بسعر واضح من مونترا وضمان مكتوب، وتحويل بنكي كامل أو عربون والباقي عند الاستلام.",
  alternates: { canonical: "/how-it-works" },
};

export default function HowItWorksPage() {
  return <HowItWorksContent />;
}
