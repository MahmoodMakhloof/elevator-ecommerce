import type { Metadata } from "next";
import { absoluteUrl, SITE_NAME_AR } from "@/lib/seo/site";
import { JoinContent } from "./JoinContent";

const TITLE = "انضم لمونترا: تاجر قطع غيار أو مصنع كبائن أو فني | Montra";
const DESCRIPTION =
  "انضم مجانًا إلى سوق مونترا المفتوح للمصاعد: تصلك طلبات عملاء جادّين في بلدك، وترسل عروضك بنفسك، وتحصل على شارة «موثّق» وصفحة يراها العملاء. للتجار ومصانع الكبائن والفنيين وشركات التركيب والصيانة.";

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
