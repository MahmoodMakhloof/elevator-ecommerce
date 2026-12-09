import type { Metadata } from "next";
import { JsonLd } from "@/components/seo/JsonLd";
import { faqJsonLd } from "@/lib/home/faq";
import { HOW_FAQ } from "@/lib/how-it-works/faq";
import { SITE_URL } from "@/lib/seo/site";
import { HowItWorksContent } from "./HowItWorksContent";

const TITLE = "كيف تعمل مونترا: اطلب عروض أسعار قطع المصاعد والفنيين";
const DESCRIPTION =
  "اطلب قطعة غيار أو فنيًا أو مناقصة أو كابينة، فتصلك عروض من تجار وفنيين وشركات ومصانع موثّقين. قارن واختر وتعامل مباشرة، بلا رسوم خدمة على العميل.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: `${SITE_URL}/how-it-works` },
  openGraph: { title: TITLE, description: DESCRIPTION, url: `${SITE_URL}/how-it-works`, type: "website" },
};

export default function HowItWorksPage() {
  return (
    <>
      <JsonLd data={faqJsonLd(HOW_FAQ)} />
      <HowItWorksContent />
    </>
  );
}
