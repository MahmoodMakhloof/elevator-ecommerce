import type { Metadata } from "next";
import { absoluteUrl, SITE_NAME_AR } from "@/lib/seo/site";
import { JoinContent } from "./JoinContent";

const TITLE = "انضم لمونترا كمورد أو مصنع كبائن | Montra";
const DESCRIPTION =
  "بيع قطع غيار الأسانسير أو كبائنك على مونترا: الطلبات بتوصلك على واتساب وبوابة الشركاء، أسعارك في شيت واحد، هويتك سرّ، وتسوية واضحة بتحويل بنكي أو إنستاباي. جرّب الديمو وقدّم في دقيقتين.";

export const metadata: Metadata = {
  // Absolute: the root layout's template would append the brand a second time.
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: absoluteUrl("/join") },
  openGraph: {
    type: "website",
    siteName: SITE_NAME_AR,
    locale: "ar_EG",
    title: TITLE,
    description: DESCRIPTION,
    url: absoluteUrl("/join"),
  },
  robots: { index: true, follow: true },
};

export default function JoinPage() {
  // JoinContent reads `?kind=` inside its own Suspense boundary, so the rest
  // of the page prerenders as static HTML.
  return <JoinContent />;
}
