import type { Metadata } from "next";
import { HowItWorksContent } from "./HowItWorksContent";

export const metadata: Metadata = {
  title: "كيف يعمل مونترا",
  description:
    "إزاي تتعامل مع مونترا خطوة بخطوة: اطلب قطع الغيار أونلاين، أو ابدأ مشروع بقائمة مواد تلقائية، أو صمّم كابينتك واعرف سعرها فورًا — وادفع بتحويل بنكي كامل أو عربون والباقي عند الاستلام، وتابع طلبك لحد ما يوصلك.",
  alternates: { canonical: "/how-it-works" },
};

export default function HowItWorksPage() {
  return <HowItWorksContent />;
}
